import path from "node:path";
import { fileURLToPath } from "node:url";

const defaultUploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

export const uploadsDirectory = path.resolve(process.env.UPLOADS_DIR || defaultUploadsDirectory);
