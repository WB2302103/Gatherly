import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { contactSchema } from "../validation/schemas.js";

const router = Router();

router.post("/", asyncHandler(async (req, res) => {
  const input = contactSchema.parse(req.body);
  const result = await pool.query(
    "INSERT INTO contact_messages (name, email, message) VALUES ($1, $2, $3) RETURNING id, created_at",
    [input.name, input.email, input.message],
  );
  return res.status(201).json({ message: "Contact message received", ...result.rows[0] });
}));

export default router;
