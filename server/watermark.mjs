import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const MARK_PATH = join(dirname(fileURLToPath(import.meta.url)), "assets", "meroauction-wm-tile.png");
let markBuffer;

function watermarkMark() {
  if (!markBuffer) markBuffer = readFileSync(MARK_PATH);
  return markBuffer;
}

/**
 * Bake one MeroAuction mark into the photo file (Save/Download).
 * Do not tile: a repeating stamp reads as barcode stripes on the listing.
 */
export async function applyListingWatermark(imageBuffer) {
  const image = sharp(imageBuffer);
  const meta = await image.metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (width < 160 || height < 160) return imageBuffer;

  const targetW = Math.max(96, Math.min(220, Math.floor(width * 0.22)));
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
