/**
 * Stamp a single MeroAuction mark onto existing listing photos on disk.
 * Do not re-run on files that already have the old tiled pattern.
 *   node --import dotenv/config scripts/watermark-listing-photos.mjs
 * Skips a file if a sibling ".ma-wm" marker already exists.
 */
import { readdir, writeFile, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { applyListingWatermark } from "../server/watermark.mjs";

const root =
  process.env.UPLOAD_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", ".data", "uploads");
const dir = join(root, "listings");

const files = (await readdir(dir).catch(() => [])).filter((name) =>
  /\.(jpe?g|png|webp)$/i.test(name),
);
if (!files.length) {
  console.log("No listing photos in", dir);
  process.exit(0);
}

let done = 0;
let skipped = 0;
for (const name of files) {
  const path = join(dir, name);
  const marker = `${path}.ma-wm`;
  if (existsSync(marker)) {
    skipped += 1;
    continue;
  }
  try {
    const input = await readFile(path);
    const output = await applyListingWatermark(input);
    await writeFile(path, output);
    await writeFile(marker, "ok\n");
    done += 1;
    console.log("watermarked", name);
  } catch (err) {
    console.warn("skip", name, err.message);
  }
}
console.log(`done ${done}, already marked ${skipped}, folder ${dir}`);
