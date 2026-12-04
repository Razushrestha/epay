import { query } from "./db.mjs";

let serialReady = null;

export function ensureOrderSerials() {
  if (!serialReady) {
    serialReady = query(`
      CREATE SEQUENCE IF NOT EXISTS mero_order_number_seq;
      CREATE SEQUENCE IF NOT EXISTS mero_invoice_number_seq;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(32);
      CREATE UNIQUE INDEX IF NOT EXISTS orders_invoice_number_uidx
        ON orders (invoice_number)
        WHERE invoice_number IS NOT NULL;
    `).catch((err) => {
      serialReady = null;
      throw err;
    });
  }
  return serialReady;
}

function padded(n) {
  return String(n).padStart(6, "0");
}

export async function nextOrderNumber(client = null) {
  await ensureOrderSerials();
  const run = client ? client.query.bind(client) : query;
  const year = new Date().getFullYear();
  const { rows } = await run(`SELECT nextval('mero_order_number_seq') AS n`);
  return `ORD-${year}-${padded(rows[0].n)}`;
}

export async function nextInvoiceNumber(client = null) {
  await ensureOrderSerials();
  const run = client ? client.query.bind(client) : query;
  const year = new Date().getFullYear();
  const { rows } = await run(`SELECT nextval('mero_invoice_number_seq') AS n`);
  return `INV-${year}-${padded(rows[0].n)}`;
}

export async function issueInvoice(orderId) {
  await ensureOrderSerials();
  const existing = await query(`SELECT invoice_number FROM orders WHERE id = $1`, [orderId]);
  if (existing.rows[0]?.invoice_number) return existing.rows[0].invoice_number;
  const invoiceNumber = await nextInvoiceNumber();
  const saved = await query(
    `UPDATE orders SET invoice_number = $2
     WHERE id = $1 AND invoice_number IS NULL
     RETURNING invoice_number`,
    [orderId, invoiceNumber],
  );
  return saved.rows[0]?.invoice_number || invoiceNumber;
}
