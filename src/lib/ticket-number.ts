export function ticketNumber(id: unknown) {
  const n = Number(id);
  if (!Number.isFinite(n) || n < 1) return "";
  return `TKT-${String(Math.trunc(n)).padStart(6, "0")}`;
}
