
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

jest.mock("../config/db", () => ({
  query: jest.fn(),
}));

const db = require("../config/db");
const app = require("../app");

process.env.JWT_SECRET = "test_secret_key";

describe("Student Registration Portal API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // HEALTH CHECK
  test("GET /api/health should return API running message", async () => {
    const response = await request(app).get("/api/health");

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Student Registration Portal API is running",
    });
  });

  // REGISTRATION TESTS
  describe("POST /api/auth/register", () => {
    test("should reject registration when required fields are missing", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send({ email: "test@example.com" });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toBe(
        "Full name, email and password are required"
      );
      expect(db.query).not.toHaveBeenCalled();
    });

    test("should register a new user successfully", async () => {
      db.query
        .mockResolvedValueOnce([[], []])
        .mockResolvedValueOnce([{ insertId: 1 }, []]);

      const response = await request(app)
        .post("/api/auth/register")
        .send({
          full_name: "Test User",
          email: "test@example.com",
          password: "password123",
          phone: "9876543210",
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.message).toBe(
        "User registered successfully"
      );
      expect(response.body.user).toMatchObject({
        id: 1,
        full_name: "Test User",
        email: "test@example.com",
        phone: "9876543210",
        role: "staff",
      });

      expect(db.query).toHaveBeenCalledTimes(2);
    });

    test("should reject an already registered email", async () => {
      db.query.mockResolvedValueOnce([[{ id: 1 }], []]);

      const response = await request(app)
        .post("/api/auth/register")
        .send({
          full_name: "Test User",
          email: "existing@example.com",
          password: "password123",
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toBe(
        "Email already registered"
      );
      expect(db.query).toHaveBeenCalledTimes(1);
    });
  });

  // LOGIN TESTS
  describe("POST /api/auth/login", () => {
    test("should reject login when required fields are missing", async () => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ email: "test@example.com" });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toBe(
        "Email and password are required"
      );
    });

    test("should reject login when email does not exist", async () => {
      db.query.mockResolvedValueOnce([[], []]);

      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "unknown@example.com",
          password: "password123",
        });

      expect(response.statusCode).toBe(401);
      expect(response.body.message).toBe(
        "Invalid email or password"
      );
    });

    test("should reject login with incorrect password", async () => {
      const hashedPassword = await bcrypt.hash("correct123", 10);

      db.query.mockResolvedValueOnce([
        [{
          id: 1,
          full_name: "Test User",
          email: "test@example.com",
          password: hashedPassword,
          role: "staff",
        }],
        [],
      ]);

      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@example.com",
          password: "wrong123",
        });

      expect(response.statusCode).toBe(401);
      expect(response.body.message).toBe(
        "Invalid email or password"
      );
    });

    test("should login successfully and return a JWT token", async () => {
      const hashedPassword = await bcrypt.hash("password123", 10);

      db.query.mockResolvedValueOnce([
        [{
          id: 1,
          full_name: "Test User",
          email: "test@example.com",
          password: hashedPassword,
          phone: "9876543210",
          profile_image: null,
          role: "staff",
          is_verified: 1,
        }],
        [],
      ]);

      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@example.com",
          password: "password123",
        });

      expect(response.statusCode).toBe(200);
      expect(response.body.message).toBe("Login successful");
      expect(response.body.token).toBeDefined();

      const decoded = jwt.verify(
        response.body.token,
        process.env.JWT_SECRET
      );

      expect(decoded.id).toBe(1);
      expect(decoded.role).toBe("staff");
    });
  });

  // PROFILE AUTHENTICATION TESTS
  describe("GET /api/auth/profile", () => {
    test("should reject requests without a token", async () => {
      const response = await request(app)
        .get("/api/auth/profile");

      expect(response.statusCode).toBe(401);
      expect(response.body.message).toBe(
        "Access denied. No token provided"
      );
    });

    test("should reject requests with an invalid token", async () => {
      const response = await request(app)
        .get("/api/auth/profile")
        .set("Authorization", "Bearer invalid_token");

      expect(response.statusCode).toBe(401);
      expect(response.body.message).toBe(
        "Invalid or expired token"
      );
    });

    test("should return the logged-in user's profile", async () => {
      const token = jwt.sign(
        { id: 1, role: "staff" },
        process.env.JWT_SECRET
      );

      db.query.mockResolvedValueOnce([
        [{
          id: 1,
          full_name: "Test User",
          email: "test@example.com",
          phone: "9876543210",
          role: "staff",
          is_verified: 1,
        }],
        [],
      ]);

      const response = await request(app)
        .get("/api/auth/profile")
        .set("Authorization", `Bearer ${token}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.id).toBe(1);
      expect(response.body.email).toBe("test@example.com");
    });
  });
});
