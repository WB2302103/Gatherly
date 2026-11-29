import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";
import { bookingSchema, uuidSchema } from "../validation/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/me", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.quantity, b.status, b.created_at,
            e.id AS event_id, e.title, e.slug, e.starts_at, e.location, e.price, e.currency
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC`,
    [req.user.id],
  );
  return res.json({ bookings: result.rows });
}));

router.post("/", asyncHandler(async (req, res) => {
  const input = bookingSchema.parse(req.body);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const eventResult = await client.query(
      "SELECT id, capacity FROM events WHERE id = $1 FOR UPDATE",
      [input.eventId],
    );
    if (!eventResult.rowCount) throw new HttpError(404, "Event not found");

    const existingResult = await client.query(
      "SELECT id, status FROM bookings WHERE user_id = $1 AND event_id = $2",
      [req.user.id, input.eventId],
    );
    if (existingResult.rows[0]?.status === "confirmed") {
      throw new HttpError(409, "You already have a booking for this event");
    }

    if (eventResult.rows[0].capacity !== null) {
      const bookedResult = await client.query(
        "SELECT COALESCE(SUM(quantity), 0)::integer AS booked FROM bookings WHERE event_id = $1 AND status = 'confirmed'",
        [input.eventId],
      );
      if (bookedResult.rows[0].booked + input.quantity > eventResult.rows[0].capacity) {
        throw new HttpError(409, "Not enough seats are available");
      }
    }

    const result = await client.query(
      `INSERT INTO bookings (user_id, event_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, event_id)
       DO UPDATE SET quantity = EXCLUDED.quantity, status = 'confirmed', created_at = now()
       RETURNING id, user_id, event_id, quantity, status, created_at`,
      [req.user.id, input.eventId, input.quantity],
    );
    await client.query("COMMIT");
    return res.status(201).json({ booking: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const result = await pool.query(
    `UPDATE bookings SET status = 'cancelled'
     WHERE id = $1 AND user_id = $2 AND status = 'confirmed'
     RETURNING id, status`,
    [id, req.user.id],
  );
  if (!result.rowCount) throw new HttpError(404, "Active booking not found");
  return res.json({ booking: result.rows[0] });
}));

export default router;
