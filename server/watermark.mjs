import sharp from "sharp";

/**
 * Bake a repeating MeroAuction mark into listing photos so a Save/Download
 * still shows the brand (CSS overlays are not in the file).
 */
export async function applyListingWatermark(imageBuffer) {
  const image = sharp(imageBuffer);
  const meta = await image.metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (width < 32 || height < 32) return imageBuffer;

  const overlay = listingWatermarkSvg(width, height);
  const pipeline = image.composite([{ input: overlay, blend: "over" }]);
  if (meta.format === "png") {
    return pipeline.png({ compressionLevel: 9 }).toBuffer();
  }
  return pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
}

function listingWatermarkSvg(width, height) {
  const tileW = Math.max(200, Math.round(width / 4.2));
  const tileH = Math.max(90, Math.round(tileW * 0.48));
  const fontSize = Math.max(15, Math.round(tileW * 0.09));
  const y1 = Math.round(fontSize * 1.35);
  const y2 = Math.round(tileH * 0.78);
  const x2 = Math.round(tileW * 0.3);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs>
        <pattern id="ma" patternUnits="userSpaceOnUse" width="${tileW}" height="${tileH}" patternTransform="rotate(-24)">
          <text x="10" y="${y1}" fill="#ffffff" fill-opacity="0.4" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700">MeroAuction</text>
          <text x="${x2}" y="${y2}" fill="#0f1c3f" fill-opacity="0.34" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700">MeroAuction</text>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#ma)"/>
    </svg>`,
  );
}
