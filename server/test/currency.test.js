import test from "node:test";
import assert from "node:assert/strict";
import { quoteCurrency } from "../src/payments/currency.js";

test("same-currency quote does not need an exchange-rate request", async () => {
  assert.deepEqual(await quoteCurrency(1250, "BDT", "BDT"), {
    amount: 1250,
    exchangeRate: 1,
    baseCurrency: "BDT",
    currency: "BDT",
  });
});

test("currency quotes reject currencies outside checkout support", async () => {
  await assert.rejects(quoteCurrency(100, "BDT", "EUR"), /Unsupported checkout currency/);
});
