import { z } from "zod";

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());

export function parseAdminPromotionArgs(args) {
  if (args.length !== 3 || args[0] !== "--email" || args[2] !== "--confirm") {
    throw new Error("Usage: npm --prefix Backend run admin:promote -- --email <existing-user-email> --confirm");
  }

  return emailSchema.parse(args[1]);
}

export async function promoteExistingUserToAdmin(email, query) {
  const result = await query(
    "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING email",
    [email],
  );
  if (!result.rowCount) {
    throw new Error(`No user account found for ${email}. Sign up first, then run this command again.`);
  }

  return result.rows[0].email;
}
