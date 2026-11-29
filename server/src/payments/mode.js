import { HttpError } from "../lib/http-error.js";

export function getPaymentMode() {
  const mode = process.env.PAYMENT_MODE || (process.env.NODE_ENV === "production" ? "" : "simulated");
  if (mode !== "simulated" && mode !== "sandbox") {
    throw new HttpError(500, "Set PAYMENT_MODE to simulated or sandbox");
  }
  return mode;
}
