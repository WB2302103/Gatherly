import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { uploadsDirectory } from "../lib/uploads-directory.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  createEventSchema,
  eventQuerySchema,
  eventStatusSchema,
  updateEventSchema,
  uuidSchema,
} from "../validation/schemas.js";

const router = Router();
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      callback(new HttpError(400, "Choose a JPEG, PNG, or WebP image"));
      return;
    }
    callback(null, true);
  },
});

export function getEventImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mimeType: "image/png", extension: "png" };
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return { mimeType: "image/webp", extension: "webp" };
  }
  return null;
}

function slugify(title) {
  const slug = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug || `event-${randomUUID()}`;
}

function eventValues(event) {
  return {
    ...event,
    startsAt: new Date(event.starts_at).toISOString(),
    price: Number(event.price),
  };
}

function buildEventUpdate(input) {
  const columns = {
    title: "title",
    category: "category",
    description: "description",
    startsAt: "starts_at",
    location: "location",
    price: "price",
    capacity: "capacity",
    imageUrl: "image_url",
  };
  const values = [];
  const assignments = [];

  for (const [field, column] of Object.entries(columns)) {
    if (Object.hasOwn(input, field)) {
      values.push(input[field]);
      assignments.push(`${column} = $${values.length}`);
    }
  }
  if (Object.hasOwn(input, "title")) {
    values.push(slugify(input.title));
    assignments.push(`slug = $${values.length}`);
  }

  return { values, assignments };
}

router.get("/", asyncHandler(async (req, res) => {
  const query = eventQuerySchema.parse(req.query);
  const values = [];
  const filters = [];

  if (query.category) {
    values.push(query.category);
    filters.push(`category = $${values.length}`);
  }
  if (query.q) {
    values.push(`%${query.q}%`);
    filters.push(`(title ILIKE $${values.length} OR description ILIKE $${values.length} OR location ILIKE $${values.length})`);
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  values.push(query.limit, query.offset);
  const result = await pool.query(
    `SELECT id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url
     FROM events ${where ? `${where} AND status = 'approved'` : "WHERE status = 'approved'"}
     ORDER BY starts_at ASC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return res.json({ events: result.rows.map(eventValues), limit: query.limit, offset: query.offset });
}));

router.get("/mine", requireAuth, asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, title, slug, category, description, starts_at, location, price, currency,
            capacity, image_url, status
     FROM events WHERE created_by = $1
     ORDER BY created_at DESC`,
    [req.user.id],
  );
  return res.json({ events: result.rows.map(eventValues) });
}));

router.get("/admin", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, title, slug, category, description, starts_at, location, price, currency,
            capacity, image_url, status
     FROM events ORDER BY created_at DESC LIMIT 200`,
  );
  return res.json({ events: result.rows.map(eventValues) });
}));

router.get("/:slug", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url
     FROM events WHERE slug = $1 AND status = 'approved'`,
    [req.params.slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Event not found");
  return res.json({ event: eventValues(result.rows[0]) });
}));

router.post("/images", requireAuth, imageUpload.single("image"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image to upload");
  const imageType = getEventImageType(req.file.buffer);
  if (!imageType || imageType.mimeType !== req.file.mimetype) {
    throw new HttpError(400, "The selected file is not a valid JPEG, PNG, or WebP image");
  }

  await mkdir(uploadsDirectory, { recursive: true });
  const filename = `${randomUUID()}.${imageType.extension}`;
  await writeFile(path.join(uploadsDirectory, filename), req.file.buffer, { flag: "wx" });
  return res.status(201).json({ imageUrl: `/uploads/${filename}` });
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
  const input = createEventSchema.parse(req.body);
  const status = req.user.role === "admin" ? "approved" : "pending";
  const result = await pool.query(
    `INSERT INTO events (title, slug, category, description, starts_at, location, price, capacity, image_url, created_by, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url, status`,
    [
      input.title,
      slugify(input.title),
      input.category,
      input.description,
      input.startsAt,
      input.location,
      input.price,
      input.capacity ?? null,
      input.imageUrl ?? null,
      req.user.id,
      status,
    ],
  );
  return res.status(201).json({ event: eventValues(result.rows[0]) });
}));

router.patch("/:id/status", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { status } = eventStatusSchema.parse(req.body);
  const result = await pool.query(
    `UPDATE events SET status = $1, updated_at = now()
     WHERE id = $2
     RETURNING id, title, slug, category, description, starts_at, location, price, currency,
               capacity, image_url, status`,
    [status, id],
  );
  if (!result.rowCount) throw new HttpError(404, "Event not found");
  return res.json({ event: eventValues(result.rows[0]) });
}));

router.patch("/:id/submission", requireAuth, asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const input = updateEventSchema.parse(req.body);
  const { values, assignments } = buildEventUpdate(input);
  values.push(id, req.user.id);
  const eventIdParameter = values.length - 1;
  const userIdParameter = values.length;
  const result = await pool.query(
    `UPDATE events
     SET ${assignments.join(", ")}, status = 'pending', updated_at = now()
     WHERE id = $${eventIdParameter} AND created_by = $${userIdParameter}
       AND status IN ('pending', 'rejected')
     RETURNING id, title, slug, category, description, starts_at, location, price, currency,
               capacity, image_url, status`,
    values,
  );
  if (!result.rowCount) throw new HttpError(404, "Editable event submission not found");
  return res.json({ event: eventValues(result.rows[0]) });
}));

router.patch("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const input = updateEventSchema.parse(req.body);
  const { values, assignments } = buildEventUpdate(input);
  values.push(id);
  const result = await pool.query(
    `UPDATE events SET ${assignments.join(", ")}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url, status`,
    values,
  );
  if (!result.rowCount) throw new HttpError(404, "Event not found");
  return res.json({ event: eventValues(result.rows[0]) });
}));

router.delete("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const result = await pool.query("DELETE FROM events WHERE id = $1 RETURNING id", [id]);
  if (!result.rowCount) throw new HttpError(404, "Event not found");
  return res.status(204).end();
}));

export default router;
