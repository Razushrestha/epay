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
    return {
      highId: bidderId,
      highMax: max,
      price: max,
      outbidUser: null,
      lostLead: false,
    };
  }

  if (Number(highId) === Number(bidderId)) {
    const nextMax = Math.max(standingMax, max);
    return {
      highId,
      highMax: nextMax,
      price: nextMax,
      outbidUser: null,
      lostLead: false,
    };
  }

  if (max > standingMax) {
    return {
      highId: bidderId,
      highMax: max,
      price: max,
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
