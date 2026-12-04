export function ticketNumber(id) {
  const n = Number(id);
  if (!Number.isFinite(n) || n < 1) return "";
  return `TKT-${String(Math.trunc(n)).padStart(6, "0")}`;
}

/** Tickets that still need a staff reply (not waiting on the member, not resolved/closed). */
export function staffTicketQueueWhere(alias = "support_tickets") {
  return `${alias}.status IN ('open', 'assigned')
    AND COALESCE((
      SELECT COALESCE(u.is_staff, FALSE)
      FROM support_ticket_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.ticket_id = ${alias}.id
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 1
    ), FALSE) = FALSE`;
}

export function withTicketNumber(row) {
  if (!row) return row;
  return { ...row, ticket_number: ticketNumber(row.id) };
}
