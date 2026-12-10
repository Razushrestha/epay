import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const TILE_PATH = join(dirname(fileURLToPath(import.meta.url)), "assets", "meroauction-wm-tile.png");
let tileBuffer;

function watermarkTile() {
  if (!tileBuffer) tileBuffer = readFileSync(TILE_PATH);
  return tileBuffer;
}

/**
 * Bake a repeating MeroAuction mark into listing photos so a Save/Download
 * still shows the brand (CSS overlays are not in the file).
 * Uses a PNG tile so Linux servers without SVG fonts still render the words.
 */
export async function applyListingWatermark(imageBuffer) {
  const image = sharp(imageBuffer);
  const meta = await image.metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (width < 32 || height < 32) return imageBuffer;

  let tile = watermarkTile();
  const tileMeta = await sharp(tile).metadata();
  const maxW = Math.max(72, Math.floor(width * 0.7));
  const maxH = Math.max(54, Math.floor(height * 0.7));
  if ((tileMeta.width || 0) > maxW || (tileMeta.height || 0) > maxH) {
    tile = await sharp(tile)
      .resize({ width: maxW, height: maxH, fit: "inside" })
      .png()
      .toBuffer();
  }

  const pipeline = image.composite([{ input: tile, tile: true, blend: "over" }]);
  if (meta.format === "png") {
    return pipeline.png({ compressionLevel: 9 }).toBuffer();
  }
  return pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
}
