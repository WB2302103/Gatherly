import { app } from "./app.js";
import { validateEnv } from "./config/env.js";
import { pool } from "./db/pool.js";

try {
  validateEnv();
  const port = Number(process.env.PORT) || 3001;
  const server = app.listen(port, () => {
    console.log(`Gatherly API listening on http://localhost:${port}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    });
  }
} catch (error) {
  console.error(`Server configuration error: ${error.message}`);
  process.exitCode = 1;
}
