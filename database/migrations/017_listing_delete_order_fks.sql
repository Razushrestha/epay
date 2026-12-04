-- Staff can delete listings that already appear on orders. Line items keep
-- their title/price snapshot; listing_id is optional after the listing is gone.
ALTER TABLE order_items ALTER COLUMN listing_id DROP NOT NULL;

ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_listing_id_fkey;
ALTER TABLE order_items
  ADD CONSTRAINT order_items_listing_id_fkey
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE SET NULL;

ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_variation_sku_id_fkey;
ALTER TABLE order_items
  ADD CONSTRAINT order_items_variation_sku_id_fkey
  FOREIGN KEY (variation_sku_id) REFERENCES listing_variation_skus(id) ON DELETE SET NULL;
