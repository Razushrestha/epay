import { query } from "./db.mjs";

export const PRODUCT_VERIFY_ERROR =
  "This item is not verified for sale yet. Wait until an admin approves the listing.";
export const SELLER_VERIFY_ERROR =
  "This seller is not verified. You cannot buy this item until admin approval.";

export async function listingSaleAllowed(listingId) {
  const { rows } = await query(
    `SELECT l.status, l.moderation_status, u.is_staff,
            (
              SELECT k.status FROM kyc_documents k
              WHERE k.user_id = l.seller_id
              ORDER BY k.created_at DESC
              LIMIT 1
            ) AS kyc_status
     FROM listings l
     JOIN users u ON u.id = l.seller_id
     WHERE l.id = $1`,
    [listingId],
  );
  const row = rows[0];
  if (!row || row.status !== "active") {
    return { allowed: false, error: "Listing not found or unavailable" };
  }
  if (row.moderation_status !== "approved") {
    return { allowed: false, error: PRODUCT_VERIFY_ERROR };
  }
  if (!row.is_staff && row.kyc_status !== "approved") {
    return { allowed: false, error: SELLER_VERIFY_ERROR };
  }
  return { allowed: true, error: null };
}

export async function listingSaleBlock(listingId) {
  const result = await listingSaleAllowed(listingId);
  if (result.allowed) return null;
  return { status: 403, body: { error: result.error } };
}
