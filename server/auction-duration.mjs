export const MIN_AUCTION_MINUTES = 1;
export const MAX_AUCTION_MINUTES = 30 * 24 * 60;

export function auctionMinutesFromPayload(data = {}, listing = {}) {
  const rawMin = data.auction_duration_minutes ?? data.auctionDurationMinutes;
  if (rawMin != null && rawMin !== "") {
    const minutes = Number(rawMin);
    if (Number.isInteger(minutes) && minutes >= MIN_AUCTION_MINUTES && minutes <= MAX_AUCTION_MINUTES) {
      return minutes;
    }
  }
  const hours = Number(data.auction_duration);
  if (Number.isInteger(hours) && hours >= 1 && hours <= 720) return hours * 60;

  const storedMin = Number(listing.auction_duration_minutes);
  if (Number.isInteger(storedMin) && storedMin >= MIN_AUCTION_MINUTES) {
    return Math.min(MAX_AUCTION_MINUTES, storedMin);
  }
  const storedHours = Number(listing.auction_duration);
  if (Number.isInteger(storedHours) && storedHours >= 1) {
    return Math.min(MAX_AUCTION_MINUTES, storedHours * 60);
  }
  return 7 * 24 * 60;
}

export function legacyAuctionHours(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n < 1) return 168;
  return Math.max(1, Math.min(720, Math.ceil(n / 60)));
}
