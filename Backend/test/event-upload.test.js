import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

process.env.JWT_SECRET = "test-event-upload-secret";
delete process.env.UPLOADS_DIR;

const { app } = await import("../src/app.js");
let server;
let baseUrl;
let uploadedImagePath;
const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");
const token = jwt.sign({ role: "user" }, process.env.JWT_SECRET, {
  subject: randomUUID(),
  expiresIn: "1h",
});

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  if (uploadedImagePath) await rm(uploadedImagePath, { force: true });
});

test("authenticated users can upload valid images and retrieve them", async () => {
  const image = new Blob([Buffer.from([0xff, 0xd8, 0xff, 0x00])], { type: "image/jpeg" });
  const form = new FormData();
  form.append("image", image, "event.jpg");

  const response = await fetch(`${baseUrl}/api/events/images`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(response.status, 201);
  const { imageUrl } = await response.json();
  assert.match(imageUrl, /^\/uploads\/[0-9a-f-]+\.jpg$/);
  uploadedImagePath = path.join(uploadsDirectory, path.basename(imageUrl));

  const imageResponse = await fetch(`${baseUrl}${imageUrl}`);
  assert.equal(imageResponse.status, 200);
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), Buffer.from([0xff, 0xd8, 0xff, 0x00]));
  assert.deepEqual(await readFile(uploadedImagePath), Buffer.from([0xff, 0xd8, 0xff, 0x00]));
});

test("image upload rejects content that does not match its declared image type", async () => {
  const form = new FormData();
  form.append("image", new Blob(["<svg></svg>"], { type: "image/jpeg" }), "event.jpg");

  const response = await fetch(`${baseUrl}/api/events/images`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "The selected file is not a valid JPEG, PNG, or WebP image",
  });
});
