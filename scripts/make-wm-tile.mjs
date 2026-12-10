import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("server/assets", { recursive: true });
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="440" height="200">
  <text x="18" y="72" fill="#ffffff" fill-opacity="0.45" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700">MeroAuction</text>
  <text x="118" y="158" fill="#0f1c3f" fill-opacity="0.38" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700">MeroAuction</text>
</svg>`);
const tile = await sharp(svg).png().toBuffer();
const rotated = await sharp(tile)
  .rotate(-24, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();
await sharp(rotated).png().toFile("server/assets/meroauction-wm-tile.png");
const meta = await sharp(rotated).metadata();
console.log("wrote server/assets/meroauction-wm-tile.png", meta.width, "x", meta.height);
