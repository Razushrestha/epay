export function ticketNumber(id) {
  const n = Number(id);
  if (!Number.isFinite(n) || n < 1) return "";
  return `TKT-${String(Math.trunc(n)).padStart(6, "0")}`;
}

export function withTicketNumber(row) {
  if (!row) return row;
  return { ...row, ticket_number: ticketNumber(row.id) };
}
