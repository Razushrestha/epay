export function applyProxyBid({
  highId,
  highMax,
  price,
  start,
  bidderId,
  maxAmount,
  increment,
}) {
  const inc = Math.max(0, Number(increment) || 0);
  const startPrice = Math.max(0, Number(start) || 0);
  const current = Math.max(0, Number(price) || startPrice);
  const standingMax = Math.max(0, Number(highMax) || 0);
  const max = Number(maxAmount);

  if (!Number.isFinite(max) || max <= 0) {
    throw new Error("Enter a valid maximum bid");
  }

  if (!highId) {
    const floor = Math.max(startPrice, current);
    const opening = floor > 0 ? Math.min(max, floor) : max;
    return {
      highId: bidderId,
      highMax: max,
      price: opening,
      outbidUser: null,
      lostLead: false,
    };
  }

  if (Number(highId) === Number(bidderId)) {
    return {
      highId,
      highMax: Math.max(standingMax, max),
      price: current,
      outbidUser: null,
      lostLead: false,
    };
  }

  if (max > standingMax) {
    const jump = standingMax > 0 ? standingMax + inc : current + inc;
    return {
      highId: bidderId,
      highMax: max,
      price: Math.max(current, Math.min(max, jump)),
      outbidUser: highId,
      lostLead: false,
    };
  }

  if (max === standingMax) {
    return {
      highId,
      highMax: standingMax,
      price: Math.max(current, max),
      outbidUser: null,
      lostLead: true,
    };
  }

  return {
    highId,
    highMax: standingMax,
    price: Math.max(current, Math.min(standingMax, max + inc)),
    outbidUser: null,
    lostLead: true,
  };
}

export function softCloseEndsAt(endsAt, now = Date.now(), windowMs = 2 * 60 * 1000, extendMs = 5 * 60 * 1000, maxExtensions = 8, extensionCount = 0) {
  if (!endsAt) return { endsAt, extensionCount };
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(end)) return { endsAt, extensionCount };
  if (end - now >= windowMs) return { endsAt, extensionCount };
  const used = Number(extensionCount) || 0;
  if (used >= maxExtensions) return { endsAt, extensionCount: used };
  return { endsAt: new Date(now + extendMs).toISOString(), extensionCount: used + 1 };
}
