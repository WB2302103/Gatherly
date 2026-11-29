import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";
import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { validateSslCommerzTransaction } from "../payments/gateways.js";

const router = Router();

function redirectToPaymentResult(req, res) {
  const paymentId = req.query.paymentId;
  if (typeof paymentId !== "string" || !/^[0-9a-f-]{36}$/i.test(paymentId)) {
    throw new HttpError(400, "A valid paymentId is required");
  }
  const frontendUrl = new URL("/payment/result", process.env.FRONTEND_URL || "http://localhost:5173");
  frontendUrl.searchParams.set("paymentId", paymentId);
  return res.redirect(303, frontendUrl.toString());
}

function amountsMatch(left, right) {
  const first = Number(left);
  const second = Number(right);
  return Number.isFinite(first) && Number.isFinite(second) && Math.abs(first - second) < 0.01;
}

async function finalizePayment({ provider, providerRequestId, transactionRef, amount, currency, success }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT p.id, p.booking_id, p.amount, p.currency, p.status,
              b.status AS booking_status
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE p.provider = $1 AND p.provider_request_id = $2
       FOR UPDATE OF p, b`,
      [provider, providerRequestId],
    );
    if (!result.rowCount) throw new HttpError(404, "Payment request was not found");
    const payment = result.rows[0];

    if (!amountsMatch(payment.amount, amount) || payment.currency.trim().toUpperCase() !== String(currency).trim().toUpperCase()) {
      throw new HttpError(400, "Payment amount or currency does not match the booking");
    }

    if (payment.status === "paid") {
      await client.query("COMMIT");
      return;
    }
    if (payment.status !== "pending" || payment.booking_status !== "pending") {
      await client.query("COMMIT");
      return;
    }

    const paymentStatus = success ? "paid" : "failed";
    await client.query(
      `UPDATE payments
       SET status = $1, transaction_ref = $2,
           paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE NULL END,
           updated_at = now()
       WHERE id = $3`,
      [paymentStatus, transactionRef || null, payment.id],
    );
    await client.query(
      "UPDATE bookings SET status = $1 WHERE id = $2",
      [success ? "confirmed" : "cancelled", payment.booking_id],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

router.post("/hitpay", express.raw({ type: "application/json", limit: "1mb" }), asyncHandler(async (req, res) => {
  const signature = req.get("Hitpay-Signature");
  const salt = process.env.HITPAY_WEBHOOK_SALT;
  if (!salt || !signature || !Buffer.isBuffer(req.body)) {
    throw new HttpError(401, "HitPay webhook signature is missing");
  }

  const expected = createHmac("sha256", salt).update(req.body).digest();
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    throw new HttpError(401, "HitPay webhook signature is invalid");
  }
  if (received.length !== expected.length || !timingSafeEqual(expected, received)) {
    throw new HttpError(401, "HitPay webhook signature is invalid");
  }

  let payload;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    throw new HttpError(400, "HitPay webhook body is invalid JSON");
  }

  const referenceNumber = payload.reference_number;
  const paymentRequestId = payload.id;
  if (!referenceNumber || !paymentRequestId) {
    throw new HttpError(400, "HitPay webhook is missing payment references");
  }

  const status = String(payload.status || "").toLowerCase();
  const successful = status === "completed"
    && Array.isArray(payload.payments)
    && payload.payments.some((payment) => String(payment.status).toLowerCase() === "succeeded");
  const failed = status === "failed";
  if (!successful && !failed) return res.json({ received: true, processed: false });

  const paymentRequest = await pool.query(
    `SELECT id, provider_request_id
     FROM payments
     WHERE id = $1 AND provider = 'hitpay'`,
    [referenceNumber],
  );
  if (!paymentRequest.rowCount || paymentRequest.rows[0].provider_request_id !== paymentRequestId) {
    throw new HttpError(404, "HitPay payment request was not found");
  }

  await finalizePayment({
    provider: "hitpay",
    providerRequestId: paymentRequestId,
    transactionRef: payload.payments?.find((payment) => payment.id)?.id || paymentRequestId,
    amount: payload.amount,
    currency: payload.currency,
    success: successful,
  });
  return res.json({ received: true, processed: true });
}));

router.get("/sslcommerz/return", asyncHandler(async (req, res) => redirectToPaymentResult(req, res)));
router.post(
  "/sslcommerz/return",
  express.urlencoded({ extended: false, limit: "1mb" }),
  asyncHandler(async (req, res) => redirectToPaymentResult(req, res)),
);

router.post("/sslcommerz", express.urlencoded({ extended: false, limit: "1mb" }), asyncHandler(async (req, res) => {
  const { val_id: validationId, tran_id: transactionId } = req.body;
  if (!validationId || !transactionId) {
    throw new HttpError(400, "SSLCOMMERZ IPN is missing validation references");
  }

  const validation = await validateSslCommerzTransaction(validationId);
  const validStatus = ["VALID", "VALIDATED"].includes(String(validation.status).toUpperCase());
  if (!validStatus
    || validation.tran_id !== transactionId
    || !amountsMatch(validation.amount, validation.currency_amount)
    || String(validation.currency).toUpperCase() !== "BDT") {
    return res.status(200).json({ received: true, processed: false });
  }

  await finalizePayment({
    provider: "sslcommerz",
    providerRequestId: transactionId,
    transactionRef: validation.bank_tran_id || transactionId,
    amount: validation.amount,
    currency: validation.currency,
    success: true,
  });
  return res.json({ received: true, processed: true });
}));

export default router;
