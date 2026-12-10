import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("server/assets", { recursive: true });

const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="110">
  <text x="16" y="78" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700" fill="#ffffff">MeroAuction</text>
</svg>`);

const { data, info } = await sharp(svg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 4) {
  const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
  data[i] = 255;
  data[i + 1] = 255;
  data[i + 2] = 255;
  data[i + 3] = Math.round(brightness * 0.72);
}

await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
  .png()
  .toFile("server/assets/meroauction-wm.png");

const meta = await sharp("server/assets/meroauction-wm.png").metadata();
console.log("wrote server/assets/meroauction-wm.png", meta.width, "x", meta.height, "alpha", meta.hasAlpha);
