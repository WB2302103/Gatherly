import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";
import { getPaymentMode } from "../payments/mode.js";
import { bookingSchema, uuidSchema } from "../validation/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/me", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.quantity, b.status, b.created_at,
            e.id AS event_id, e.title, e.slug, e.starts_at, e.location, e.price, e.currency,
            p.id AS payment_id, p.amount AS payment_amount, p.status AS payment_status,
            p.currency AS payment_currency, p.transaction_ref, p.paid_at
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     LEFT JOIN LATERAL (
       SELECT id, amount, currency, status, transaction_ref, paid_at
       FROM payments
       WHERE booking_id = b.id
       ORDER BY created_at DESC
       LIMIT 1
     ) p ON true
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC`,
    [req.user.id],
  );
  return res.json({ bookings: result.rows });
}));

router.post("/", asyncHandler(async (req, res) => {
  const input = bookingSchema.parse(req.body);
  const currentPaymentMode = getPaymentMode();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const eventResult = await client.query(
      `SELECT id, capacity, price, currency, starts_at <= clock_timestamp() AS has_started
       FROM events WHERE id = $1 AND status = 'approved' FOR UPDATE`,
      [input.eventId],
    );
    if (!eventResult.rowCount) throw new HttpError(404, "Event not found");
    const event = eventResult.rows[0];
    if (event.has_started) {
      throw new HttpError(409, "This event has already started and is no longer accepting bookings");
    }

    const existingResult = await client.query(
      "SELECT id, user_id, event_id, quantity, status, created_at FROM bookings WHERE user_id = $1 AND event_id = $2 FOR UPDATE",
      [req.user.id, input.eventId],
    );
    const existingBooking = existingResult.rows[0];
    if (existingBooking?.status === "confirmed") {
      throw new HttpError(409, "You already have a confirmed booking for this event");
    }

    if (existingBooking?.status === "pending") {
      const pendingPayment = await client.query(
        `SELECT id, booking_id, amount, currency, provider, status, created_at,
                base_amount, base_currency
         FROM payments WHERE booking_id = $1 AND status = 'pending' LIMIT 1`,
        [existingBooking.id],
      );
      if (pendingPayment.rowCount) {
        await client.query("COMMIT");
        return res.status(200).json({
          booking: existingBooking,
          payment: pendingPayment.rows[0],
          paymentMode: currentPaymentMode,
        });
      }
    }

    if (event.capacity !== null) {
      const bookedResult = await client.query(
        `SELECT COALESCE(SUM(quantity), 0)::integer AS booked
         FROM bookings
         WHERE event_id = $1 AND status IN ('confirmed', 'pending')
           AND ($2::uuid IS NULL OR id <> $2)`,
        [input.eventId, existingBooking?.id ?? null],
      );
      if (bookedResult.rows[0].booked + input.quantity > event.capacity) {
        throw new HttpError(409, "Not enough seats are available");
      }
    }

    const isFreeEvent = Number(event.price) === 0;
    const bookingResult = existingBooking
      ? await client.query(
        `UPDATE bookings
         SET quantity = $1, status = $2, created_at = now()
         WHERE id = $3
         RETURNING id, user_id, event_id, quantity, status, created_at`,
        [input.quantity, isFreeEvent ? "confirmed" : "pending", existingBooking.id],
      )
      : await client.query(
        `INSERT INTO bookings (user_id, event_id, quantity, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id, user_id, event_id, quantity, status, created_at`,
        [req.user.id, input.eventId, input.quantity, isFreeEvent ? "confirmed" : "pending"],
      );
    const booking = bookingResult.rows[0];

    let payment = null;
    if (!isFreeEvent) {
      const paymentResult = await client.query(
        `INSERT INTO payments (booking_id, amount, currency, base_amount, base_currency)
        SELECT $1, price * $2, currency, price * $2, currency
        FROM events WHERE id = $3
        RETURNING id, booking_id, amount, currency, provider, status, created_at,
                  base_amount, base_currency`,
        [booking.id, input.quantity, input.eventId],
      );
      payment = paymentResult.rows[0];
    }

    await client.query("COMMIT");
    return res.status(201).json({
      booking,
      payment,
      paymentMode: currentPaymentMode,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      `SELECT b.id,
              EXISTS (
                SELECT 1 FROM payments p
                WHERE p.booking_id = b.id AND p.status = 'paid'
              ) AS has_paid_payment
       FROM bookings b
       WHERE b.id = $1 AND b.user_id = $2 AND b.status IN ('pending', 'confirmed')
       FOR UPDATE OF b`,
      [id, req.user.id],
    );
    if (!bookingResult.rowCount) throw new HttpError(404, "Active booking not found");
    if (bookingResult.rows[0].has_paid_payment) {
      throw new HttpError(409, "Paid bookings cannot be cancelled online; contact support for refund assistance");
    }

    await client.query(
      `UPDATE payments SET status = 'cancelled', updated_at = now()
       WHERE booking_id = $1 AND status = 'pending'`,
      [id],
    );
    const result = await client.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING id, status",
      [id],
    );
    await client.query("COMMIT");
    return res.json({ booking: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
