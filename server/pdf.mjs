function escapePdf(text) {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

function npr(value) {
  return `NPR ${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function wrapLine(text, maxChars) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function locationLines(order) {
  return [
    order.shipping_address_line1,
    order.shipping_address_line2,
    [order.shipping_city, order.shipping_state, order.shipping_postal_code].filter(Boolean).join(", "),
    order.shipping_country || "Nepal",
  ]
    .map((line) => String(line || "").trim())
    .filter(Boolean);
}

function text(x, y, value, size = 10, font = "F1") {
  return `BT /${font} ${size} Tf 0 0 0 rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdf(value)}) Tj ET\n`;
}

function whiteText(x, y, value, size = 10, font = "F1") {
  return `BT /${font} ${size} Tf 1 1 1 rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdf(value)}) Tj ET\n`;
}

function fillRect(x, y, w, h, rgb) {
  return `${rgb} rg ${x} ${y} ${w} ${h} re f\n`;
}

function strokeLine(x1, y1, x2, y2, rgb = "0.82 0.86 0.91") {
  return `${rgb} RG 0.6 w ${x1} ${y1} m ${x2} ${y2} l S\n`;
}

export function buildInvoicePdf({ invoiceNumber, order, fees }) {
  const items = (order.items || []).filter(Boolean);
  const name = String(order.shipping_name || "Customer").trim() || "Customer";
  const address = locationLines(order);
  const dateLabel = formatDate(order.created_at);
  const left = 48;
  const right = 564;
  const width = right - left;
  const colItem = left;
  const colQty = 330;
  const colUnit = 390;
  const colAmt = 478;

  let content = "";
  content += fillRect(0, 742, 612, 50, "0.06 0.24 0.30");
  content += whiteText(left, 768, "MeroAuction", 16, "F2");
  content += whiteText(left, 752, "Kathmandu, Nepal", 9, "F1");
  content += whiteText(430, 768, "INVOICE", 18, "F2");
  content += whiteText(430, 752, invoiceNumber, 10, "F1");

  content += fillRect(left, 668, width, 58, "0.96 0.97 0.99");
  content += text(left + 12, 708, "Invoice number", 8, "F1");
  content += text(left + 12, 692, invoiceNumber, 11, "F2");
  content += text(230, 708, "Date", 8, "F1");
  content += text(230, 692, dateLabel, 11, "F2");
  content += text(380, 708, "Order", 8, "F1");
  content += text(380, 692, order.order_number || "", 11, "F2");

  content += text(left, 642, "Bill to", 8, "F1");
  content += text(left, 626, name, 12, "F2");
  let y = 610;
  for (const line of address) {
    content += text(left, y, line, 10, "F1");
    y -= 14;
  }
  if (order.shipping_phone) {
    content += text(left, y, String(order.shipping_phone), 10, "F1");
    y -= 14;
  }

  y = Math.min(y, 560) - 8;
  content += fillRect(left, y - 6, width, 22, "0.06 0.24 0.30");
  content += whiteText(colItem + 8, y, "Item", 9, "F2");
  content += whiteText(colQty, y, "Qty", 9, "F2");
  content += whiteText(colUnit, y, "Unit price", 9, "F2");
  content += whiteText(colAmt, y, "Amount", 9, "F2");
  y -= 28;

  let subtotal = 0;
  for (const item of items) {
    const qty = Number(item.quantity || 1);
    const unit = Number(item.price || 0);
    const amount = Number(item.subtotal != null ? item.subtotal : unit * qty);
    subtotal += amount;
    const titleLines = wrapLine(item.title || "Item", 42);
    const rowHeight = Math.max(18, titleLines.length * 12 + 8);
    if (y - rowHeight < 160) break;
    titleLines.forEach((line, index) => {
      content += text(colItem + 8, y - index * 12, line, 10, index === 0 ? "F2" : "F1");
    });
    content += text(colQty, y, String(qty), 10, "F1");
    content += text(colUnit, y, npr(unit), 10, "F1");
    content += text(colAmt, y, npr(amount), 10, "F2");
    y -= rowHeight;
    content += strokeLine(left, y + 10, right, y + 10);
  }

  const shipping = Number(order.shipping_amount || 0);
  if (shipping > 0) {
    content += text(colItem + 8, y, "Delivery across Nepal", 10, "F1");
    content += text(colAmt, y, npr(shipping), 10, "F1");
    y -= 18;
  }

  y -= 10;
  content += fillRect(350, y - 52, 214, 64, "0.96 0.97 0.99");
  content += text(362, y - 8, "Subtotal", 9, "F1");
  content += text(450, y - 8, npr(subtotal || Number(order.subtotal || 0)), 9, "F1");
  content += text(362, y - 24, "Shipping", 9, "F1");
  content += text(450, y - 24, npr(shipping), 9, "F1");
  content += text(362, y - 44, "Total", 12, "F2");
  content += text(450, y - 44, npr(order.total_amount), 12, "F2");

  y -= 80;
  if (fees) {
    content += text(left, y, "Seller fees (not charged to buyer)", 8, "F1");
    y -= 14;
    content += text(left, y, `Commission ${npr(fees.commission)}   Net to seller ${npr(fees.net_to_seller)}`, 9, "F1");
    y -= 22;
  }

  content += strokeLine(left, 72, right, 72, "0.06 0.24 0.30");
  content += text(left, 56, "Funds stay in escrow until delivery is confirmed.", 8, "F1");
  content += text(left, 44, "MeroAuction  ·  VAT invoice for Nepal marketplace sales", 8, "F1");

  const stream = `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    stream,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(body));
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body);
}
