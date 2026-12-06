import "dotenv/config";
import { constants } from "node:fs";
import { access, copyFile, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";
import { uploadsDirectory } from "../lib/uploads-directory.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../");
const catalogPath = path.join(projectRoot, "Frontend", "src", "data", "events.js");
const monthNumbers = new Map([
  ["Jan", 0], ["Feb", 1], ["Mar", 2], ["Apr", 3], ["May", 4], ["Jun", 5],
  ["Jul", 6], ["Aug", 7], ["Sep", 8], ["Oct", 9], ["Nov", 10], ["Dec", 11],
]);

function slugify(title) {
  const slug = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new Error(`Could not create an event slug for "${title}"`);
  return `curated-${slug}`;
}

function parseStartsAt(date, time, title) {
  const dateMatch = /^([A-Za-z]{3}) (\d{2}), (\d{4})$/.exec(date);
  const timeMatch = /^(\d{1,2}):(\d{2}) (AM|PM)$/i.exec(time);
  if (!dateMatch || !timeMatch || !monthNumbers.has(dateMatch[1])) {
    throw new Error(`Invalid curated date or time for "${title}"`);
  }

  const [, month, day, year] = dateMatch;
  const [, hourText, minuteText, meridiem] = timeMatch;
  let hour = Number(hourText) % 12;
  if (meridiem.toUpperCase() === "PM") hour += 12;

  return new Date(Date.UTC(
    Number(year),
    monthNumbers.get(month),
    Number(day),
    hour - 6,
    Number(minuteText),
  )).toISOString();
}

function parseCatalog(source) {
  const imagePaths = new Map();
  const imports = /^import\s+(\w+)\s+from\s+["']\.\.\/assets\/([^"']+)["'];/gm;
  for (const match of source.matchAll(imports)) imagePaths.set(match[1], match[2]);

  const eventsMatch = /export const events = \[([\s\S]*?)\n\];/.exec(source);
  if (!eventsMatch) throw new Error("Could not locate the curated event list in Frontend/src/data/events.js");

  const eventSource = eventsMatch[1].replace(/^\s*\/\/.*$/gm, "");
  const events = [];
  for (const match of eventSource.matchAll(/\{([^{}]+)\}/g)) {
    const fields = new Map();
    const fieldPattern = /(\w+):\s*("(?:\\.|[^"\\])*"|[\w-]+)/g;
    for (const field of match[1].matchAll(fieldPattern)) {
      const [, name, rawValue] = field;
      fields.set(name, rawValue.startsWith('"') ? JSON.parse(rawValue) : rawValue);
    }

    const requiredFields = ["title", "category", "date", "time", "location", "price", "image"];
    if (requiredFields.some((name) => !fields.has(name))) {
      throw new Error("Could not parse a curated event entry; check Frontend/src/data/events.js");
    }

    const imagePath = imagePaths.get(fields.get("image"));
    if (!imagePath) throw new Error(`Could not find the image import for "${fields.get("title")}"`);
    const price = Number(fields.get("price").replace(/[^\d.]/g, ""));
    if (!Number.isFinite(price)) throw new Error(`Invalid price for "${fields.get("title")}"`);

    const slug = slugify(fields.get("title"));
    const imageExtension = path.extname(imagePath).toLowerCase();
    const imageFilename = `${slug}${imageExtension}`;
    events.push({
      title: fields.get("title"),
      slug,
      category: fields.get("category"),
      description: `${fields.get("title")} — ${fields.get("category")} event at ${fields.get("location")}.`,
      startsAt: parseStartsAt(fields.get("date"), fields.get("time"), fields.get("title")),
      location: fields.get("location"),
      price,
      imagePath: path.join(projectRoot, "Frontend", "src", "assets", imagePath),
      imageFilename,
      imageUrl: `/uploads/${imageFilename}`,
    });
  }

  if (!events.length) throw new Error("No curated events were found to seed");
  return events;
}

async function seedCuratedEvents() {
  const source = await readFile(catalogPath, "utf8");
  const events = parseCatalog(source);
  const now = Date.now();
  const upcomingEvents = events.filter((event) => Date.parse(event.startsAt) > now);
  if (process.argv.includes("--dry-run")) {
    for (const event of upcomingEvents) await access(event.imagePath);
    console.log(`Dry run: ${upcomingEvents.length} upcoming curated events and images are ready; no database changes were made.`);
    return;
  }

  const client = await pool.connect();
  const copiedFiles = [];

  try {
    await client.query("BEGIN");
    const slugs = upcomingEvents.map((event) => event.slug);
    const existing = await client.query("SELECT slug FROM events WHERE slug = ANY($1::text[])", [slugs]);
    const existingSlugs = new Set(existing.rows.map((row) => row.slug));
    const newEvents = upcomingEvents.filter((event) => !existingSlugs.has(event.slug));

    if (!newEvents.length) {
      await client.query("COMMIT");
      console.log("No upcoming curated events need seeding; no database changes were made.");
      return;
    }

    await mkdir(uploadsDirectory, { recursive: true });
    for (const event of newEvents) {
      const destination = path.join(uploadsDirectory, event.imageFilename);
      try {
        await copyFile(event.imagePath, destination, constants.COPYFILE_EXCL);
        copiedFiles.push(destination);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }

    const values = [];
    const rows = newEvents.map((event) => {
      const offset = values.length;
      values.push(
        event.title,
        event.slug,
        event.category,
        event.description,
        event.startsAt,
        event.location,
        event.price,
        event.imageUrl,
      );
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4},
        $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, 'approved')`;
    });

    const result = await client.query(
      `INSERT INTO events (title, slug, category, description, starts_at, location, price, image_url, status)
       VALUES ${rows.join(", ")}
       ON CONFLICT (slug) DO NOTHING`,
      values,
    );
    await client.query("COMMIT");
    console.log(`Added ${result.rowCount} upcoming curated events to the database.`);
  } catch (error) {
    await client.query("ROLLBACK");
    await Promise.all(copiedFiles.map((filename) => rm(filename, { force: true })));
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedCuratedEvents().catch((error) => {
  console.error("Curated event seeding failed:", error.message);
  process.exitCode = 1;
});
