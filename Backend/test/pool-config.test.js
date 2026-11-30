import test from "node:test";
import assert from "node:assert/strict";
import { createPoolConfig } from "../src/db/pool.js";

test("pool config uses separate PostgreSQL environment variables when complete", () => {
  const config = createPoolConfig({
    PGHOST: "localhost",
    PGPORT: "5433",
    PGDATABASE: "gatherly",
    PGUSER: "postgres",
    PGPASSWORD: "test-password",
  });

  assert.deepEqual(config, {
    host: "localhost",
    port: 5433,
    database: "gatherly",
    user: "postgres",
    password: "test-password",
    ssl: undefined,
  });
});

test("pool config retains DATABASE_URL compatibility", () => {
  const connectionString = "postgresql://user:password@localhost:5433/gatherly";
  assert.equal(createPoolConfig({ DATABASE_URL: connectionString }).connectionString, connectionString);
});

test("pool config rejects an invalid PostgreSQL port", () => {
  assert.throws(() => createPoolConfig({
    PGHOST: "localhost",
    PGPORT: "invalid",
    PGDATABASE: "gatherly",
    PGUSER: "postgres",
    PGPASSWORD: "test-password",
  }), /PGPORT must be a valid TCP port/);
});
