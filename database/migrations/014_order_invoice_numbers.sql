CREATE SEQUENCE IF NOT EXISTS mero_order_number_seq;
CREATE SEQUENCE IF NOT EXISTS mero_invoice_number_seq;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(32);

CREATE UNIQUE INDEX IF NOT EXISTS orders_invoice_number_uidx
  ON orders (invoice_number)
  WHERE invoice_number IS NOT NULL;
