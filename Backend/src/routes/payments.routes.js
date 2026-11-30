import { randomUUID } from "node:crypto";
import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";
import { quoteCurrency } from "../payments/currency.js";
import { startHitPayCheckout, startSslCommerzCheckout } from "../payments/gateways.js";
import { getPaymentMode } from "../payments/mode.js";
import {
  paymentCheckoutSchema,
  paymentQuoteSchema,
  simulatedPaymentSchema,
  uuidSchema,
} from "../validation/schemas.js";

const router = Router();

router.use(requireAuth);

async function getQuote(amount, baseCurrency, currency) {
  try {
    return await quoteCurrency(amount, baseCurrency, currency);
  } catch (error) {
    throw new HttpError(503, error.message || "Could not calculate the currency conversion");
  }
}

router.get("/me", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT p.id, p.booking_id, p.amount, p.currency, p.base_amount, p.base_currency,
            p.exchange_rate, p.provider, p.transaction_ref, p.status, p.paid_at,
            p.created_at, e.title AS event_title
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY p.created_at DESC`,
    [req.user.id],
  );
  return res.json({ payments: result.rows });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const paymentId = uuidSchema.parse(req.params.id);
  const result = await pool.query(
    `SELECT p.id, p.booking_id, p.amount, p.currency, p.provider, p.status,
            p.transaction_ref, p.paid_at, b.status AS booking_status
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     WHERE p.id = $1 AND b.user_id = $2`,
    [paymentId, req.user.id],
  );
  if (!result.rowCount) throw new HttpError(404, "Payment not found");
  return res.json({ payment: result.rows[0] });
}));

router.post("/:id/quote", asyncHandler(async (req, res) => {
  const paymentId = uuidSchema.parse(req.params.id);
  const { currency } = paymentQuoteSchema.parse(req.body);
  const result = await pool.query(
    `SELECT p.base_amount, p.base_currency, b.user_id
     FROM payments p JOIN bookings b ON b.id = p.booking_id
     WHERE p.id = $1 AND b.user_id = $2`,
    [paymentId, req.user.id],
  );
  if (!result.rowCount) throw new HttpError(404, "Payment not found");

  const quote = await getQuote(result.rows[0].base_amount, result.rows[0].base_currency, currency);
  return res.json({
    quote,
    gateway: currency === "BDT" ? "SSLCOMMERZ" : "HitPay",
    estimated: quote.baseCurrency !== quote.currency,
  });
}));

router.post("/:id/checkout", asyncHandler(async (req, res) => {
  const paymentId = uuidSchema.parse(req.params.id);
  const input = paymentCheckoutSchema.parse(req.body);
  const mode = getPaymentMode();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT p.id, p.booking_id, p.status, p.amount, p.currency, p.provider,
              p.provider_request_id, p.checkout_url, p.base_amount, p.base_currency,
              b.status AS booking_status, b.quantity, e.title AS event_title,
              u.name AS customer_name, u.email AS customer_email
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       JOIN events e ON e.id = b.event_id
       JOIN users u ON u.id = b.user_id
       WHERE p.id = $1 AND b.user_id = $2
       FOR UPDATE OF p, b`,
      [paymentId, req.user.id],
    );
    if (!result.rowCount) throw new HttpError(404, "Payment not found");
    const payment = result.rows[0];
    if (payment.status !== "pending" || payment.booking_status !== "pending") {
      throw new HttpError(409, "This booking is no longer awaiting payment");
    }

    if (mode === "sandbox" && payment.checkout_url) {
      if (payment.currency !== input.currency) {
        throw new HttpError(409, "A checkout session already exists; continue with that currency or cancel the booking");
      }
      await client.query("COMMIT");
      return res.json({
        checkoutMode: mode,
        gateway: payment.provider,
        checkoutUrl: payment.checkout_url,
        payment: { id: payment.id, amount: payment.amount, currency: payment.currency },
      });
    }

    const quote = await getQuote(payment.base_amount, payment.base_currency, input.currency);
    if (mode === "simulated") {
      await client.query(
        `UPDATE payments
         SET amount = $1, currency = $2, exchange_rate = $3, provider = 'simulated',
             provider_request_id = NULL, checkout_url = NULL, updated_at = now()
         WHERE id = $4`,
        [quote.amount, quote.currency, quote.exchangeRate, paymentId],
      );
      await client.query("COMMIT");
      return res.json({
        checkoutMode: mode,
        gateway: quote.currency === "BDT" ? "SSLCOMMERZ" : "HitPay",
        quote,
        payment: { id: paymentId, amount: quote.amount, currency: quote.currency },
      });
    }

    const provider = quote.currency === "BDT" ? "sslcommerz" : "hitpay";
    if (provider === "sslcommerz" && (!input.phone || !input.address || !input.city || !input.country)) {
      throw new HttpError(400, "Phone, address, city, and country are required for SSLCOMMERZ checkout");
    }

    const paymentForProvider = {
      ...payment,
      amount: quote.amount,
      currency: quote.currency,
    };
    const customer = {
      name: payment.customer_name,
      email: payment.customer_email,
      phone: input.phone || "",
      address: input.address || "",
      city: input.city || "",
      country: input.country || "",
    };
    const gatewaySession = provider === "sslcommerz"
      ? await startSslCommerzCheckout({
        payment: paymentForProvider,
        customer,
        eventTitle: payment.event_title,
      })
      : await startHitPayCheckout({
        payment: paymentForProvider,
        customer,
        eventTitle: payment.event_title,
      });

    await client.query(
      `UPDATE payments
       SET amount = $1, currency = $2, exchange_rate = $3, provider = $4,
           provider_request_id = $5, checkout_url = $6, updated_at = now()
       WHERE id = $7`,
      [
        quote.amount,
        quote.currency,
        quote.exchangeRate,
        provider,
        gatewaySession.providerRequestId,
        gatewaySession.checkoutUrl,
        paymentId,
      ],
    );
    await client.query("COMMIT");
    return res.json({
      checkoutMode: mode,
      gateway: gatewaySession.provider,
      checkoutUrl: gatewaySession.checkoutUrl,
      payment: { id: paymentId, amount: quote.amount, currency: quote.currency },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

router.post("/:id/simulate", asyncHandler(async (req, res) => {
  if (getPaymentMode() !== "simulated") {
    throw new HttpError(403, "Simulated payment outcomes are disabled in sandbox mode");
  }
  const paymentId = uuidSchema.parse(req.params.id);
  const { outcome } = simulatedPaymentSchema.parse(req.body);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const paymentResult = await client.query(
      `SELECT p.id, p.booking_id, p.status, p.provider, b.user_id, b.status AS booking_status
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE p.id = $1 AND b.user_id = $2
       FOR UPDATE OF p, b`,
      [paymentId, req.user.id],
    );
    if (!paymentResult.rowCount) throw new HttpError(404, "Pending payment not found");

    const payment = paymentResult.rows[0];
    if (payment.status !== "pending" || payment.booking_status !== "pending") {
      throw new HttpError(409, "This payment is no longer pending");
    }
    if (payment.provider !== "simulated") {
      throw new HttpError(403, "This payment was not created in simulated mode");
    }

    const paymentStatus = outcome === "success" ? "paid" : "failed";
    const bookingStatus = outcome === "success" ? "confirmed" : "cancelled";
    const transactionRef = outcome === "success" ? `SIM-${randomUUID()}` : null;

    await client.query(
      `UPDATE payments
       SET status = $1, transaction_ref = $2, paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE NULL END,
           updated_at = now()
       WHERE id = $3`,
      [paymentStatus, transactionRef, paymentId],
    );
    await client.query(
      "UPDATE bookings SET status = $1 WHERE id = $2",
      [bookingStatus, payment.booking_id],
    );
    await client.query("COMMIT");

    return res.json({
      payment: { id: paymentId, status: paymentStatus, transactionRef },
      booking: { id: payment.booking_id, status: bookingStatus },
      simulated: true,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
