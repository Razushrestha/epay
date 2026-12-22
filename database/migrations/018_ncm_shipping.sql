ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ncm_order_id TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ncm_track_id TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ncm_status TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ncm_delivery_charge NUMERIC(12,2);

CREATE UNIQUE INDEX IF NOT EXISTS shipments_ncm_order_id_uidx
  ON shipments (ncm_order_id)
  WHERE ncm_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ncm_webhook_events (
  id BIGSERIAL PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  event TEXT,
  ncm_order_id TEXT,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE shipping_policies ADD COLUMN IF NOT EXISTS ncm_origin_branch TEXT;
