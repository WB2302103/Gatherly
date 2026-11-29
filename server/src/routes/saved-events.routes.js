import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";
import { savedEventSchema, uuidSchema } from "../validation/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT e.id, e.title, e.slug, e.category, e.starts_at, e.location, e.price, e.currency, e.image_url,
            s.created_at AS saved_at
     FROM saved_events s
     JOIN events e ON e.id = s.event_id
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC`,
    [req.user.id],
  );
  return res.json({ events: result.rows });
}));

router.post("/", asyncHandler(async (req, res) => {
  const input = savedEventSchema.parse(req.body);
  const result = await pool.query(
    `INSERT INTO saved_events (user_id, event_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id, event_id) DO NOTHING
     RETURNING user_id, event_id, created_at`,
    [req.user.id, input.eventId],
  );
  if (!result.rowCount) return res.status(200).json({ saved: true });
  return res.status(201).json({ saved: result.rows[0] });
}));

router.delete("/:eventId", asyncHandler(async (req, res) => {
  const eventId = uuidSchema.parse(req.params.eventId);
  const result = await pool.query(
    "DELETE FROM saved_events WHERE user_id = $1 AND event_id = $2 RETURNING event_id",
    [req.user.id, eventId],
  );
  if (!result.rowCount) throw new HttpError(404, "Saved event not found");
  return res.status(204).end();
}));

export default router;
