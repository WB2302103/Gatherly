import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";
import { loginSchema, signupSchema } from "../validation/schemas.js";

const router = Router();

function createAccessToken(user) {
  return jwt.sign({ role: user.role }, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

router.post("/signup", asyncHandler(async (req, res) => {
  const input = signupSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await pool.query(
    "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role",
    [input.name, input.email, passwordHash],
  );
  const user = result.rows[0];
  return res.status(201).json({ user: publicUser(user), token: createAccessToken(user) });
}));

router.post("/login", asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await pool.query(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1",
    [input.email],
  );
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
    throw new HttpError(401, "Email or password is incorrect");
  }
  return res.json({ user: publicUser(user), token: createAccessToken(user) });
}));

router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const result = await pool.query(
    "SELECT id, name, email, role FROM users WHERE id = $1",
    [req.user.id],
  );
  if (!result.rowCount) throw new HttpError(401, "The account for this token no longer exists");
  return res.json({ user: publicUser(result.rows[0]) });
}));

export default router;
