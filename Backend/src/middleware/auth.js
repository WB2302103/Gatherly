import jwt from "jsonwebtoken";
import { HttpError } from "../lib/http-error.js";

export function requireAuth(req, res, next) {
  const authorization = req.get("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return next(new HttpError(401, "A bearer token is required"));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload !== "object" || typeof payload.sub !== "string" || !["user", "admin"].includes(payload.role)) {
      throw new Error("Invalid token payload");
    }
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch {
    return next(new HttpError(401, "The access token is invalid or expired"));
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return next(new HttpError(403, "Administrator access is required"));
  }
  return next();
}
