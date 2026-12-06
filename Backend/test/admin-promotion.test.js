import test from "node:test";
import assert from "node:assert/strict";
import { parseAdminPromotionArgs, promoteExistingUserToAdmin } from "../src/lib/admin-promotion.js";

test("admin promotion requires an explicit confirmation and normalizes email", () => {
  assert.equal(
    parseAdminPromotionArgs(["--email", "  ADMIN@example.com ", "--confirm"]),
    "admin@example.com",
  );
  assert.throws(() => parseAdminPromotionArgs(["--email", "admin@example.com"]));
  assert.throws(() => parseAdminPromotionArgs(["--email", "not-an-email", "--confirm"]));
});

test("admin promotion updates only the requested existing account", async () => {
  let receivedQuery;
  const email = await promoteExistingUserToAdmin("admin@example.com", async (query, values) => {
    receivedQuery = { query, values };
    return { rowCount: 1, rows: [{ email: "admin@example.com" }] };
  });

  assert.equal(email, "admin@example.com");
  assert.deepEqual(receivedQuery, {
    query: "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING email",
    values: ["admin@example.com"],
  });
});

test("admin promotion reports when the account does not exist", async () => {
  await assert.rejects(
    promoteExistingUserToAdmin("missing@example.com", async () => ({ rowCount: 0, rows: [] })),
    /Sign up first/,
  );
});
