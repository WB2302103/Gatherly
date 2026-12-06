import "dotenv/config";
import { pool } from "../db/pool.js";
import { parseAdminPromotionArgs, promoteExistingUserToAdmin } from "../lib/admin-promotion.js";

async function main() {
  try {
    const email = parseAdminPromotionArgs(process.argv.slice(2));
    const promotedEmail = await promoteExistingUserToAdmin(
      email,
      (text, values) => pool.query(text, values),
    );
    console.log(`Administrator role granted to ${promotedEmail}. Log out and log in again to refresh your access token.`);
  } catch (error) {
    console.error(`Admin promotion failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
