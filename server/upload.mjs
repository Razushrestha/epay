/**
 * Photo Upload Handler
 * Handles file uploads with EXIF stripping, image optimization, and optional background removal
 * Now uses Neon Object Storage (S3-compatible) for production-ready file storage
 */

import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { query } from './db.mjs';
import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';
import { fs as fsAdapter } from 'files-sdk/fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicObjectUrl } from './cdn.mjs';
import { applyListingWatermark } from './watermark.mjs';

// Storage backend:
//   STORAGE_DRIVER=fs  -> files live on this server's disk under UPLOAD_DIR (VPS hosting).
//                         A web server (nginx) must serve that folder at /uploads/.
//                         Leave AWS_ENDPOINT_URL_S3 and CDN_PUBLIC_URL unset so URLs stay /uploads/...
//   otherwise          -> Neon Object Storage (S3-compatible), the original behaviour.
const uploadRoot =
  process.env.UPLOAD_DIR || join(dirname(fileURLToPath(import.meta.url)), '..', '.data', 'uploads');
const storage = new Files({
  adapter:
    process.env.STORAGE_DRIVER === 'fs'
      ? fsAdapter({ root: uploadRoot })
      : neon({ bucket: 'uploads' }),
});

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

/**
 * Apply EXIF orientation, then encode without metadata.
 * Do not call withMetadata() — that keeps GPS, camera, and timestamps.
 */
async function privacySafeImage(input, { width, height, fit = 'inside', format = 'jpeg', quality = 85 } = {}) {
  const pipeline = sharp(input)
    .rotate()
    .resize(width, height, {
      fit,
      withoutEnlargement: fit === 'inside',
    });
  if (format === 'png') {
    return pipeline.png({ quality: 90, compressionLevel: 9 }).toBuffer();
  }
  return pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
}

const ENABLE_BACKGROUND_REMOVAL = process.env.REMOVE_BACKGROUND === 'true';
const BACKGROUND_THRESHOLD = Number(process.env.BACKGROUND_THRESHOLD || 240);

/**
 * Punch out near-white pixels (brightness >= 240/255) to alpha.
 * Preserves the product subject; outputs a transparent PNG.
 */
async function stripWhiteBackground(imageBuffer, threshold = BACKGROUND_THRESHOLD) {
  const { data, info } = await sharp(imageBuffer)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (brightness >= threshold) {
      data[i + 3] = 0;
    }
  }

  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

/**
 * Parse multipart form data
 */
async function parseMultipartForm(req) {
  const type = String(req.headers['content-type'] || '');
  const match = type.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  const boundary = (match?.[1] || match?.[2] || '').trim();
  if (!boundary) {
    throw new Error('No boundary found in content-type');
  }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  const parts = buffer.toString('binary').split(`--${boundary}`);

  const files = [];
  const fields = {};

  for (const part of parts) {
    if (!part.includes('Content-Disposition')) continue;
    const nameMatch = part.match(/name="([^"]+)"/);
    const filenameMatch = part.match(/filename="([^"]+)"/);
    const contentTypeMatch = part.match(/Content-Type:\s*(.+)/i);

    if (filenameMatch && contentTypeMatch) {
      const name = nameMatch?.[1] || 'file';
      const filename = filenameMatch[1];
      const contentType = contentTypeMatch[1].trim();
      const dataStart = part.indexOf('\r\n\r\n') + 4;
      const dataEnd = part.lastIndexOf('\r\n');
      const data = Buffer.from(part.slice(dataStart, dataEnd), 'binary');
      files.push({ name, filename, contentType, data });
    } else if (nameMatch) {
      const dataStart = part.indexOf('\r\n\r\n') + 4;
      const dataEnd = part.lastIndexOf('\r\n');
      fields[nameMatch[1]] = part.slice(dataStart, dataEnd);
    }
  }

  return { fields, files };
}

/**
 * Process and upload photo
 */
export async function uploadPhoto(req, listingId, userId) {
  try {
    // Parse multipart form
    const { fields, files } = await parseMultipartForm(req);

    if (!files || files.length === 0) {
      return { status: 400, body: { error: 'No file uploaded' } };
    }

    const file = files[0];
    const originalName = String(file.filename || '');
    const fileExt = originalName.includes('.') ? originalName.slice(originalName.lastIndexOf('.')).toLowerCase() : '';
    const allowedExt = ['.jpg', '.jpeg', '.png', '.webp'];

    if (file.data.length > MAX_FILE_SIZE) {
      return {
        status: 400,
        body: { error: `${originalName || 'That file'} is too large. Only JPEG, PNG, and WebP under 10MB are accepted.` },
      };
    }

    if (!ALLOWED_TYPES.includes(file.contentType) || (fileExt && !allowedExt.includes(fileExt))) {
      return {
        status: 400,
        body: { error: `${originalName || 'That file'} is not a supported image. Only JPEG, PNG, and WebP under 10MB are accepted.` },
      };
    }

    try {
      const probe = await sharp(file.data).metadata();
      if (!['jpeg', 'png', 'webp'].includes(String(probe.format || ''))) {
        return {
          status: 400,
          body: { error: `${originalName || 'That file'} is not a JPEG, PNG, or WebP image.` },
        };
      }
    } catch {
      return {
        status: 400,
        body: { error: `${originalName || 'That file'} is not a JPEG, PNG, or WebP image.` },
      };
    }

    // Verify listing ownership
    const ownerCheck = await query(
      'SELECT seller_id FROM listings WHERE id = $1',
      [listingId]
    );

    if (!ownerCheck.rows[0] || Number(ownerCheck.rows[0].seller_id) !== Number(userId)) {
      return { status: 403, body: { error: 'Not authorized' } };
    }

    const existingCount = await query(
      'SELECT COUNT(*)::int AS n FROM listing_photos WHERE listing_id = $1',
      [listingId]
    );
    if (Number(existingCount.rows[0]?.n || 0) >= 12) {
      return { status: 400, body: { error: 'Listings can have up to 12 photos' } };
    }

    const removeBackground = fields.removeBackground === 'true' || ENABLE_BACKGROUND_REMOVAL;

    let imageData = file.data;
    let outputFormat = 'jpeg';

    if (removeBackground) {
      try {
        imageData = await stripWhiteBackground(file.data);
        outputFormat = 'png';
      } catch (err) {
        console.error('Background removal failed, using original:', err);
        imageData = file.data;
        outputFormat = 'jpeg';
      }
    }

    let processedImage = await privacySafeImage(imageData, {
      width: 1200,
      height: 1200,
      fit: 'inside',
      format: outputFormat,
      quality: 85,
    });
    processedImage = await applyListingWatermark(processedImage);

    let thumbnail = await privacySafeImage(file.data, {
      width: 300,
      height: 300,
      fit: 'cover',
      format: 'jpeg',
      quality: 85,
    });
    thumbnail = await applyListingWatermark(thumbnail);

    // Get image metadata
    const metadata = await sharp(processedImage).metadata();

    // Generate unique filename with correct extension
    const ext = outputFormat === 'png' ? 'png' : 'jpg';
    const filename = `${listingId}-${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;
    const thumbnailFilename = `thumb-${filename.replace(`.${ext}`, '.jpg')}`; // Thumbnail always JPEG

    // Upload to Neon Object Storage
    const contentType = outputFormat === 'png' ? 'image/png' : 'image/jpeg';
    
    await storage.upload(`listings/${filename}`, processedImage, { 
      contentType,
      cacheControl: 'public, max-age=31536000' // Cache for 1 year
    });
    
    await storage.upload(`listings/${thumbnailFilename}`, thumbnail, { 
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=31536000'
    });

    const photoUrl = publicObjectUrl(`listings/${filename}`);
    const thumbnailUrl = publicObjectUrl(`listings/${thumbnailFilename}`);

    // Get current photo count to determine position
    const countResult = await query(
      'SELECT COALESCE(MAX(position), -1) + 1 as next_pos FROM listing_photos WHERE listing_id = $1',
      [listingId]
    );
    const position = countResult.rows[0].next_pos;

    // Check if this should be primary (first photo)
    const isPrimary = position === 0;

    // Save to database
    const result = await query(
      `INSERT INTO listing_photos 
         (listing_id, url, thumbnail_url, position, width, height, size_bytes, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        listingId, 
        photoUrl, 
        thumbnailUrl,
        position, 
        metadata.width, 
        metadata.height, 
        processedImage.length,
        isPrimary
      ]
    );

    return {
      status: 201,
      body: {
        success: true,
        photo: result.rows[0],
        backgroundRemoved: removeBackground,
        format: outputFormat,
        message: removeBackground 
          ? 'Photo uploaded successfully with background removed'
          : 'Photo uploaded successfully'
      }
    };

  } catch (error) {
    console.error('Photo upload error:', error);
    return { 
      status: 500, 
      body: { error: 'Failed to upload photo', details: error.message } 
    };
  }
}

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

function storageKeyFromUrl(url, folder) {
  const value = String(url || "");
  const marker = `/uploads/${folder}/`;
  const idx = value.indexOf(marker);
  if (idx === -1) return null;
  const name = value.slice(idx + marker.length).split("?")[0];
  return name ? `${folder}/${name}` : null;
}

export async function uploadAvatar(req, userId) {
  try {
    const { files } = await parseMultipartForm(req);
    const file = files?.[0];
    if (!file) return { status: 400, body: { error: "Choose a photo to upload." } };
    if (!ALLOWED_TYPES.includes(file.contentType)) {
      return { status: 400, body: { error: "Use a JPG, PNG, or WebP image." } };
    }
    if (file.data.length > AVATAR_MAX_BYTES) {
      return { status: 400, body: { error: "Photo must be 5 MB or smaller." } };
    }

    const processed = await privacySafeImage(file.data, {
      width: 512,
      height: 512,
      fit: "cover",
      format: "jpeg",
      quality: 85,
    });

    const filename = `${userId}-${Date.now()}-${randomBytes(6).toString("hex")}.jpg`;
    const key = `avatars/${filename}`;
    let photoUrl = publicObjectUrl(key);
    try {
      await storage.upload(key, processed, {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=31536000",
      });
    } catch (err) {
      console.error("[avatar] object storage failed", err?.message || err);
      photoUrl = `data:image/jpeg;base64,${processed.toString("base64")}`;
    }

    const previous = await query(`SELECT avatar_url FROM user_profiles WHERE user_id = $1`, [userId]);
    const previousKey = storageKeyFromUrl(previous.rows[0]?.avatar_url, "avatars");
    if (previousKey) {
      try {
        await storage.delete(previousKey);
      } catch (err) {
        console.warn("[avatar] could not delete previous file", err?.message || err);
      }
    }

    await query(
      `INSERT INTO user_profiles (user_id, avatar_url)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET avatar_url = EXCLUDED.avatar_url`,
      [userId, photoUrl],
    );

    return { status: 200, body: { avatarUrl: photoUrl } };
  } catch (error) {
    console.error("Avatar upload error:", error);
    return { status: 500, body: { error: "Could not upload that photo." } };
  }
}

export async function clearAvatar(userId) {
  const previous = await query(`SELECT avatar_url FROM user_profiles WHERE user_id = $1`, [userId]);
  const previousKey = storageKeyFromUrl(previous.rows[0]?.avatar_url, "avatars");
  if (previousKey) {
    try {
      await storage.delete(previousKey);
    } catch (err) {
      console.warn("[avatar] could not delete file", err?.message || err);
    }
  }
  await query(`UPDATE user_profiles SET avatar_url = NULL WHERE user_id = $1`, [userId]);
  return { status: 200, body: { avatarUrl: null } };
}

/**
 * Delete photo
 */
export async function deletePhoto(photoId, userId) {
  try {
    // Get photo details and verify ownership
    const result = await query(
      `SELECT p.*, l.seller_id
       FROM listing_photos p
       JOIN listings l ON p.listing_id = l.id
       WHERE p.id = $1`,
      [photoId]
    );

    if (!result.rows[0]) {
      return { status: 404, body: { error: 'Photo not found' } };
    }

    const photo = result.rows[0];
    if (photo.seller_id !== userId) {
      return { status: 403, body: { error: 'Not authorized' } };
    }

    // Extract filename from URL (format: https://.../uploads/listings/filename.jpg)
    const filename = photo.url.split('/').pop();
    const thumbnailFilename = photo.thumbnail_url.split('/').pop();

    try {
      // Delete from Neon Object Storage
      await storage.delete(`listings/${filename}`);
      await storage.delete(`listings/${thumbnailFilename}`);
    } catch (err) {
      console.warn('Failed to delete file from storage:', err.message);
      // Continue even if file deletion fails
    }

    // Delete from database
    await query('DELETE FROM listing_photos WHERE id = $1', [photoId]);

    // If this was primary, set next photo as primary
    if (photo.is_primary) {
      await query(
        `UPDATE listing_photos 
         SET is_primary = true 
         WHERE listing_id = $1 
         ORDER BY position 
         LIMIT 1`,
        [photo.listing_id]
      );
    }

    return { status: 200, body: { success: true } };

  } catch (error) {
    console.error('Photo delete error:', error);
    return { 
      status: 500, 
      body: { error: 'Failed to delete photo', details: error.message } 
    };
  }
}

/**
 * Set photo as primary
 */
export async function setPrimaryPhoto(photoId, userId) {
  try {
    // Get photo details and verify ownership
    const result = await query(
      `SELECT p.*, l.seller_id
       FROM listing_photos p
       JOIN listings l ON p.listing_id = l.id
       WHERE p.id = $1`,
      [photoId]
    );

    if (!result.rows[0]) {
      return { status: 404, body: { error: 'Photo not found' } };
    }

    const photo = result.rows[0];
    if (Number(photo.seller_id) !== Number(userId)) {
      return { status: 403, body: { error: 'Not authorized' } };
    }

    // Unset all primary photos for this listing
    await query(
      'UPDATE listing_photos SET is_primary = false WHERE listing_id = $1',
      [photo.listing_id]
    );

    // Set this photo as primary
    await query(
      'UPDATE listing_photos SET is_primary = true WHERE id = $1',
      [photoId]
    );

    return { status: 200, body: { success: true } };

  } catch (error) {
    console.error('Set primary photo error:', error);
    return { 
      status: 500, 
      body: { error: 'Failed to set primary photo', details: error.message } 
    };
  }
}

/**
 * Persist seller drag-to-reorder of listing photos.
 */
export async function reorderListingPhotos(listingId, photoIds, userId) {
  try {
    const owner = await query('SELECT seller_id FROM listings WHERE id = $1', [listingId]);
    if (!owner.rows[0] || Number(owner.rows[0].seller_id) !== Number(userId)) {
      return { status: 403, body: { error: 'Not authorized' } };
    }
    const ids = (Array.isArray(photoIds) ? photoIds : []).map(Number).filter((id) => Number.isInteger(id) && id > 0);
    if (!ids.length) {
      return { status: 400, body: { error: 'photo_ids required' } };
    }

    const existing = await query('SELECT id FROM listing_photos WHERE listing_id = $1', [listingId]);
    const allowed = new Set(existing.rows.map((row) => Number(row.id)));
    const ordered = [];
    for (const id of ids) {
      if (allowed.has(id) && !ordered.includes(id)) ordered.push(id);
    }
    for (const id of allowed) {
      if (!ordered.includes(id)) ordered.push(id);
    }

    for (let position = 0; position < ordered.length; position += 1) {
      await query(
        'UPDATE listing_photos SET position = $1 WHERE id = $2 AND listing_id = $3',
        [position, ordered[position], listingId]
      );
    }

    return { status: 200, body: { success: true, photo_ids: ordered } };
  } catch (error) {
    console.error('Reorder photos error:', error);
    return {
      status: 500,
      body: { error: 'Failed to reorder photos', details: error.message },
    };
  }
}

const BANNER_MAX_BYTES = 10 * 1024 * 1024;

function bannerFileKind(file) {
  const type = String(file.contentType || "").toLowerCase();
  const name = String(file.filename || "").toLowerCase();
  if (type.includes("webm") || name.endsWith(".webm")) return { ext: "webm", contentType: "video/webm", kind: "video" };
  if (type.includes("quicktime") || name.endsWith(".mov")) return { ext: "mov", contentType: "video/quicktime", kind: "video" };
  if (type.includes("mp4") || name.endsWith(".mp4") || name.endsWith(".m4v")) return { ext: "mp4", contentType: "video/mp4", kind: "video" };
  if (type.includes("gif") || name.endsWith(".gif")) return { ext: "gif", contentType: "image/gif", kind: "image" };
  if (type.includes("png") || name.endsWith(".png")) return { ext: "png", contentType: "image/png", kind: "image" };
  if (type.includes("webp") || name.endsWith(".webp")) return { ext: "webp", contentType: "image/webp", kind: "image" };
  if (type.includes("jpeg") || type.includes("jpg") || name.endsWith(".jpg") || name.endsWith(".jpeg")) {
    return { ext: "jpg", contentType: "image/jpeg", kind: "image" };
  }
  return null;
}

/** Staff CMS: image or short video for homepage / listing ad slots. */
export async function uploadBannerMedia(req) {
  try {
    const { files } = await parseMultipartForm(req);
    const file = files.find((row) => row.name === "file" || row.name === "media") || files[0];
    if (!file) return { status: 400, body: { error: "Choose an image or video to upload." } };
    if (file.data.length > BANNER_MAX_BYTES) {
      return { status: 400, body: { error: "File must be 10 MB or smaller." } };
    }
    const kind = bannerFileKind(file);
    if (!kind) {
      return { status: 400, body: { error: "Use JPG, PNG, WebP, GIF, MP4, or WebM." } };
    }

    let payload = file.data;
    let contentType = kind.contentType;
    let ext = kind.ext;
    if (kind.kind === "image" && ext !== "gif") {
      payload = await privacySafeImage(file.data, { width: 1920, height: 480, fit: "inside", format: ext === "png" ? "png" : "jpeg" });
      if (ext !== "png") {
        ext = "jpg";
        contentType = "image/jpeg";
      }
    }

    const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
    const key = `banners/${filename}`;
    await storage.upload(key, payload, {
      contentType,
      cacheControl: "public, max-age=31536000",
    });
    const url = publicObjectUrl(key);
    return { status: 200, body: { url, kind: kind.kind, contentType } };
  } catch (error) {
    console.error("Banner upload error:", error);
    return { status: 500, body: { error: "Could not upload that file." } };
  }
}
