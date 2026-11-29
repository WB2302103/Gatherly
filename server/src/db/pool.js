import "dotenv/config";
import pg from "pg";

const { Pool } = pg;

const separateConfigKeys = ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"];

export function createPoolConfig(env = process.env) {
  const ssl = env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined;
  const hasSeparateConfig = separateConfigKeys.every((key) => env[key]);

  if (hasSeparateConfig) {
    const port = Number(env.PGPORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("PGPORT must be a valid TCP port");
    }

    return {
      host: env.PGHOST,
      port,
      database: env.PGDATABASE,
      user: env.PGUSER,
      password: env.PGPASSWORD,
      ssl,
    };
  }

  return { connectionString: env.DATABASE_URL, ssl };
}

export const pool = new Pool(createPoolConfig());
