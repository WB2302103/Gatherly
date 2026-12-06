import express from "express";
import cors from "cors";
import { pool } from "./db/pool.js";
import { asyncHandler } from "./lib/async-handler.js";
import { HttpError } from "./lib/http-error.js";
import { uploadsDirectory } from "./lib/uploads-directory.js";
import { errorHandler } from "./middleware/error-handler.js";
import authRoutes from "./routes/auth.routes.js";
import bookingRoutes from "./routes/bookings.routes.js";
import contactRoutes from "./routes/contact.routes.js";
import eventRoutes from "./routes/events.routes.js";
import paymentRoutes from "./routes/payments.routes.js";
import paymentWebhookRoutes from "./routes/payment-webhooks.routes.js";
import savedEventRoutes from "./routes/saved-events.routes.js";

export const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new HttpError(403, "Origin is not allowed by CORS"));
  },
}));
app.use("/api/webhooks", paymentWebhookRoutes);
app.use("/uploads", express.static(uploadsDirectory, { dotfiles: "deny", index: false }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", asyncHandler(async (req, res) => {
  await pool.query("SELECT 1");
  return res.json({ status: "ok", database: "connected" });
}));
app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/saved-events", savedEventRoutes);
app.use("/api/contact", contactRoutes);
app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errorHandler);
