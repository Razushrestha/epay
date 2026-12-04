import assert from "node:assert/strict";
import { applyProxyBid, softCloseEndsAt } from "./auctions-math.mjs";

function bid(partial) {
  return applyProxyBid({
    highId: null,
    highMax: 0,
    price: 0,
    start: 1000,
    bidderId: 2,
    maxAmount: 1000,
    increment: 50,
    ...partial,
  });
}

const first = bid({ maxAmount: 5000 });
assert.equal(first.highId, 2);
assert.equal(first.highMax, 5000);
assert.equal(first.price, 1000);
assert.equal(first.lostLead, false);

const raiseOwn = bid({
  highId: 2,
  highMax: 5000,
  price: 1000,
  bidderId: 2,
  maxAmount: 7000,
});
assert.equal(raiseOwn.highId, 2);
assert.equal(raiseOwn.highMax, 7000);
assert.equal(raiseOwn.price, 1000);

const challengerWins = bid({
  highId: 2,
  highMax: 5000,
  price: 1000,
  bidderId: 3,
  maxAmount: 6000,
});
assert.equal(challengerWins.highId, 3);
assert.equal(challengerWins.outbidUser, 2);
assert.equal(challengerWins.price, 5050);

const challengerLoses = bid({
  highId: 2,
  highMax: 5000,
  price: 1000,
  bidderId: 3,
  maxAmount: 2000,
});
assert.equal(challengerLoses.highId, 2);
assert.equal(challengerLoses.lostLead, true);
assert.equal(challengerLoses.price, 2050);

const tieKeepsEarlier = bid({
  highId: 2,
  highMax: 5000,
  price: 1000,
  bidderId: 3,
  maxAmount: 5000,
});
assert.equal(tieKeepsEarlier.highId, 2);
assert.equal(tieKeepsEarlier.lostLead, true);
assert.equal(tieKeepsEarlier.price, 5000);

const noStart = bid({ start: 0, price: 0, maxAmount: 800 });
assert.equal(noStart.price, 800);

const orphanedCurrent = bid({
  highId: null,
  start: 1000,
  price: 5000,
  maxAmount: 8000,
});
assert.equal(orphanedCurrent.highId, 2);
assert.equal(orphanedCurrent.price, 5000);
assert.equal(orphanedCurrent.highMax, 8000);

assert.throws(() => bid({ maxAmount: Number.NaN }), /valid maximum/);
assert.throws(() => bid({ maxAmount: 0 }), /valid maximum/);

const now = Date.parse("2026-12-04T12:00:00.000Z");
const far = softCloseEndsAt("2026-12-04T13:00:00.000Z", now);
assert.equal(far.endsAt, "2026-12-04T13:00:00.000Z");
assert.equal(far.extensionCount, 0);

const close = softCloseEndsAt("2026-12-04T12:01:00.000Z", now, 2 * 60 * 1000, 5 * 60 * 1000, 8, 0);
assert.equal(close.extensionCount, 1);
assert.equal(new Date(close.endsAt).getTime() - now, 5 * 60 * 1000);

const capped = softCloseEndsAt("2026-12-04T12:01:00.000Z", now, 2 * 60 * 1000, 5 * 60 * 1000, 8, 8);
assert.equal(capped.extensionCount, 8);
assert.equal(capped.endsAt, "2026-12-04T12:01:00.000Z");

let lead = bid({ maxAmount: 3000 });
lead = applyProxyBid({
  highId: lead.highId,
  highMax: lead.highMax,
  price: lead.price,
  start: 1000,
  bidderId: 3,
  maxAmount: 2500,
  increment: 50,
});
assert.equal(lead.highId, 2);
assert.equal(lead.price, 2550);
lead = applyProxyBid({
  highId: lead.highId,
  highMax: lead.highMax,
  price: lead.price,
  start: 1000,
  bidderId: 3,
  maxAmount: 4000,
  increment: 50,
});
assert.equal(lead.highId, 3);
assert.equal(lead.price, 3050);

console.log("auctions-math tests passed");
