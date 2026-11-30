import "dotenv/config";

export function validateEnv() {
  const separateDatabaseConfig = ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"];
  const hasSeparateDatabaseConfig = separateDatabaseConfig.every((key) => process.env[key]);
  const missing = [];

  if (!process.env.DATABASE_URL && !hasSeparateDatabaseConfig) {
    missing.push("DATABASE_URL or PGHOST, PGPORT, PGDATABASE, PGUSER, and PGPASSWORD");
  }
  if (!process.env.JWT_SECRET) missing.push("JWT_SECRET");

  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters long");
  }
}
