import test from "node:test";
import assert from "node:assert/strict";
import {
  bookingSchema,
  contactSchema,
  createEventSchema,
  eventStatusSchema,
  loginSchema,
  paymentCheckoutSchema,
  simulatedPaymentSchema,
  signupSchema,
} from "../src/validation/schemas.js";

test("signup normalizes email and rejects short passwords", () => {
  assert.equal(signupSchema.parse({
    name: "  Gatherly User ",
    email: "  USER@example.com ",
    password: "secure-password",
  }).email, "user@example.com");

  assert.equal(signupSchema.safeParse({
    name: "User",
    email: "user@example.com",
    password: "short",
  }).success, false);
});

test("login rejects invalid email addresses", () => {
  assert.equal(loginSchema.safeParse({ email: "bad-email", password: "anything" }).success, false);
});

test("event creation requires valid category, date, and non-negative price", () => {
  const validEvent = {
    title: "Gatherly Workshop",
    category: "Workshop",
    description: "A hands-on event",
    startsAt: "2027-01-15T10:00:00Z",
    location: "Dhaka",
    price: 500,
  };

  assert.equal(createEventSchema.safeParse(validEvent).success, true);
  assert.equal(createEventSchema.safeParse({ ...validEvent, price: -1 }).success, false);
  assert.equal(createEventSchema.safeParse({ ...validEvent, category: "Other" }).success, false);
  assert.equal(createEventSchema.safeParse({ ...validEvent, imageUrl: "/uploads/01234567-89ab-cdef-0123-456789abcdef.jpg" }).success, true);
  assert.equal(createEventSchema.safeParse({ ...validEvent, imageUrl: "javascript:alert(1)" }).success, false);
});

test("event review status only accepts approved or rejected", () => {
  assert.equal(eventStatusSchema.safeParse({ status: "approved" }).success, true);
  assert.equal(eventStatusSchema.safeParse({ status: "rejected" }).success, true);
  assert.equal(eventStatusSchema.safeParse({ status: "pending" }).success, false);
});

test("booking quantity is limited to ten and defaults to one", () => {
  const eventId = "92f3f1ea-8607-44af-9d62-a8bb20ca565b";
  assert.equal(bookingSchema.parse({ eventId }).quantity, 1);
  assert.equal(bookingSchema.safeParse({ eventId, quantity: 11 }).success, false);
});

test("simulated payment accepts only success or failure outcomes", () => {
  assert.equal(simulatedPaymentSchema.safeParse({ outcome: "success" }).success, true);
  assert.equal(simulatedPaymentSchema.safeParse({ outcome: "failure" }).success, true);
  assert.equal(simulatedPaymentSchema.safeParse({ outcome: "paid" }).success, false);
});

test("payment checkout accepts only supported currencies", () => {
  assert.equal(paymentCheckoutSchema.safeParse({ currency: "BDT" }).success, true);
  assert.equal(paymentCheckoutSchema.safeParse({ currency: "SGD" }).success, true);
  assert.equal(paymentCheckoutSchema.safeParse({ currency: "EUR" }).success, false);
});

test("contact messages require content and a valid email", () => {
  assert.equal(contactSchema.safeParse({ name: "A", email: "a@example.com", message: "Hello" }).success, true);
  assert.equal(contactSchema.safeParse({ name: "A", email: "invalid", message: "Hello" }).success, false);
});
