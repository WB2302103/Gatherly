import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/app.js";

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("unknown API routes return a JSON 404", async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Route not found" });
});

test("protected routes reject requests without a bearer token", async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "A bearer token is required" });

  const paymentResponse = await fetch(`${baseUrl}/api/payments/me`);
  assert.equal(paymentResponse.status, 401);
  assert.deepEqual(await paymentResponse.json(), { error: "A bearer token is required" });

  const imageResponse = await fetch(`${baseUrl}/api/events/images`, { method: "POST" });
  assert.equal(imageResponse.status, 401);
  assert.deepEqual(await imageResponse.json(), { error: "A bearer token is required" });
});

test("payment webhooks reject missing HitPay signatures", async () => {
  const response = await fetch(`${baseUrl}/api/webhooks/hitpay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "HitPay webhook signature is missing" });
});

test("CORS rejects origins outside the configured allowlist", async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`, {
    headers: { Origin: "https://not-allowed.example" },
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "Origin is not allowed by CORS" });
});
