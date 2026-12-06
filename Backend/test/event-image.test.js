import test from "node:test";
import assert from "node:assert/strict";
import { getEventImageType } from "../src/routes/events.routes.js";

test("event image type is identified from JPEG, PNG, and WebP signatures", () => {
  assert.deepEqual(getEventImageType(Buffer.from([0xff, 0xd8, 0xff, 0x00])), {
    mimeType: "image/jpeg",
    extension: "jpg",
  });
  assert.deepEqual(getEventImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), {
    mimeType: "image/png",
    extension: "png",
  });
  assert.deepEqual(getEventImageType(Buffer.from("RIFF0000WEBP")), {
    mimeType: "image/webp",
    extension: "webp",
  });
  assert.equal(getEventImageType(Buffer.from("<svg></svg>")), null);
});
