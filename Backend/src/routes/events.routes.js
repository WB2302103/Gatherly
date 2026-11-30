import { randomUUID } from "node:crypto";
import { Router } from "express";
import { pool } from "../db/pool.js";
import { asyncHandler } from "../lib/async-handler.js";
import { HttpError } from "../lib/http-error.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  createEventSchema,
  eventQuerySchema,
  updateEventSchema,
  uuidSchema,
} from "../validation/schemas.js";

const router = Router();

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
     FROM events ${where}
     ORDER BY starts_at ASC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return res.json({ events: result.rows.map(eventValues), limit: query.limit, offset: query.offset });
}));

router.get("/:slug", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url
     FROM events WHERE slug = $1`,
    [req.params.slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Event not found");
  return res.json({ event: eventValues(result.rows[0]) });
}));

router.post("/", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const input = createEventSchema.parse(req.body);
  const result = await pool.query(
    `INSERT INTO events (title, slug, category, description, starts_at, location, price, capacity, image_url, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url`,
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
    ],
  );
  return res.status(201).json({ event: eventValues(result.rows[0]) });
}));

router.patch("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const input = updateEventSchema.parse(req.body);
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

  values.push(id);
  const result = await pool.query(
    `UPDATE events SET ${assignments.join(", ")}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING id, title, slug, category, description, starts_at, location, price, currency, capacity, image_url`,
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
