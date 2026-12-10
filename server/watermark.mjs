import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const MARK_PATH = join(dirname(fileURLToPath(import.meta.url)), "assets", "meroauction-wm.png");
let markBuffer;

function watermarkMark() {
  if (!markBuffer) markBuffer = readFileSync(MARK_PATH);
  return markBuffer;
}

/**
 * Bake a single MeroAuction word into the photo file (Save/Download).
 * One mark only: no tile, no second colour layer, no barcode pattern.
 */
export async function applyListingWatermark(imageBuffer) {
  const image = sharp(imageBuffer);
  const meta = await image.metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (width < 160 || height < 160) return imageBuffer;

  const targetW = Math.max(110, Math.min(280, Math.floor(width * 0.28)));
  const mark = await sharp(watermarkMark())
    .resize({ width: targetW, fit: "inside" })
    .png()
    .toBuffer();

  const pipeline = image.composite([
    {
      input: mark,
      gravity: "southeast",
      blend: "over",
    },
  ]);
  if (meta.format === "png") {
    return pipeline.png({ compressionLevel: 9 }).toBuffer();
  }
  return pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
}
