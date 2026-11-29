import test from "node:test";
import assert from "node:assert/strict";
import { getPaymentMode } from "../src/payments/mode.js";

test("payment mode defaults to simulation only outside production", () => {
  const previousMode = process.env.PAYMENT_MODE;
  const previousNodeEnv = process.env.NODE_ENV;

  try {
    delete process.env.PAYMENT_MODE;
    process.env.NODE_ENV = "development";
    assert.equal(getPaymentMode(), "simulated");

    process.env.NODE_ENV = "production";
    assert.throws(() => getPaymentMode(), /Set PAYMENT_MODE/);
  } finally {
    if (previousMode === undefined) delete process.env.PAYMENT_MODE;
    else process.env.PAYMENT_MODE = previousMode;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
