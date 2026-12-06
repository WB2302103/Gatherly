import { ZodError } from "zod";

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "Image must be 5 MB or smaller" });
  }

  if (error instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      details: error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
    });
  }

  if (error.code === "23505") {
    return res.status(409).json({ error: "A record with these details already exists" });
  }

  if (error.code === "23503") {
    return res.status(400).json({ error: "A referenced record does not exist" });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  return res.status(status).json({ error: status >= 500 ? "Internal server error" : error.message });
}
