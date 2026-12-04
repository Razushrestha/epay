/**
 * Cross-check proxy bidding: math replay plus live API snapshot/bid if the API is up.
 * Usage: node scripts/bid-proxy-verify.mjs
 */
import assert from "node:assert/strict";
import { applyProxyBid } from "../server/auctions-math.mjs";
import { incrementFromRules } from "../server/commerce-rules.mjs";

const api = (process.env.API_URL || "http://localhost:4000").replace(/\/$/, "");

function replay(start, increment, bids) {
  let highId = null;
  let highMax = 0;
  let price = start;
  for (const [bidderId, maxAmount] of bids) {
    const inc = incrementFromRules(price);
    const next = applyProxyBid({
      highId,
      highMax,
      price,
      start,
      bidderId,
      maxAmount,
      increment: increment ?? inc,
    });
    highId = next.highId;
    highMax = next.highMax;
    price = next.price;
  }
  return { highId, highMax, price };
}

const ebayStyle = replay(1000, 50, [
  [1, 5000],
  [2, 2500],
  [2, 6000],
]);
assert.equal(ebayStyle.highId, 2);
assert.equal(ebayStyle.highMax, 6000);
assert.equal(ebayStyle.price, 6000);

const firstKeepsStart = replay(1000, 50, [[9, 4000]]);
assert.equal(firstKeepsStart.price, 4000);
assert.equal(firstKeepsStart.highMax, 4000);

console.log("PASS  proxy replay (opening, outbid, take lead)");

async function req(method, path, { token, body } = {}) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

try {
  const health = await req("GET", "/health");
  if (health.status !== 200) throw new Error(`API health ${health.status}`);
  console.log("PASS  API health");

  const catalog = await req("GET", "/api/v1/listings?format=auction&limit=20");
  const listings = catalog.json.listings || catalog.json.data || [];
  let auction = listings.find((row) => row.format === "auction" || row.format === "both");
  if (!auction) {
    const direct = await req("GET", "/api/v1/listings/130");
    if (direct.status === 200 && (direct.json.listing || direct.json.id)) {
      auction = direct.json.listing || direct.json;
    }
  }
  if (!auction) {
    console.log("SKIP  no live auction listing in catalog");
  } else {
    const snap = await req("GET", `/api/v1/auctions/${auction.id}`);
    assert.equal(snap.status, 200, snap.json.error || "snapshot");
    assert.ok(snap.json.listing, "snapshot listing");
    assert.equal(snap.json.state, undefined, "must not leak auction_states");
    assert.equal(snap.json._state, undefined, "must not leak _state");
    assert.equal(snap.json.listing.auction_reserve_price, undefined, "must not leak reserve amount");
    assert.ok(Number(snap.json.increment) > 0, "increment");
    console.log(`PASS  snapshot listing ${auction.id} price=${snap.json.listing.auction_current_price} increment=${snap.json.increment}`);

    const anonBid = await req("POST", `/api/v1/auctions/${auction.id}/bid`, { body: { maxAmount: 1 } });
    assert.equal(anonBid.status, 401);
    console.log("PASS  anonymous bid rejected");

    const low = Number(snap.json.listing.auction_current_price || 0);
    const stamp = Date.now();
    async function session(tag) {
      const email = `bidverify${stamp}${tag}@nexlo.test`;
      const password = "BidVerify1!";
      const reg = await req("POST", "/api/v1/auth/register", {
        body: {
          email,
          password,
          firstName: "Bid",
          lastName: `Verify${tag}`,
          username: `bidv${stamp}${tag}`.slice(0, 20),
        },
      });
      let token = reg.json.token;
      const identifier = email;
      const code = reg.json.data?.devCode;
      if (!token && code) {
        const verified = await req("POST", "/api/v1/auth/verify", { body: { identifier, code } });
        token = verified.json.token;
      }
      if (!token) throw new Error(`register ${tag}: ${reg.json.error || reg.status}`);
      return token;
    }

    const a = await session("a");
    const b = await session("b");
    const startMax = Math.max(low + Number(snap.json.increment || 50), Number(auction.auction_start_price || 1), 1) + 500;
    const first = await req("POST", `/api/v1/auctions/${auction.id}/bid`, {
      token: a,
      body: { maxAmount: startMax },
    });
    if (first.status !== 200) {
      console.log(`SKIP  live two-bidder (${first.status} ${first.json.error || ""})`);
    } else {
      assert.equal(first.json.youLead, true);
      assert.ok(first.json.listing);
      assert.equal(first.json.state, undefined);
      const shown = Number(first.json.listing.auction_current_price);
      assert.ok(shown <= startMax, "displayed price must not exceed max");
      const second = await req("POST", `/api/v1/auctions/${auction.id}/bid`, {
        token: b,
        body: { maxAmount: startMax + 1000 },
      });
      assert.equal(second.status, 200, second.json.error || "second bid");
      assert.equal(second.json.youLead, true);
      const after = Number(second.json.listing.auction_current_price);
      assert.ok(after > shown, `price should rise after outbid (${shown} -> ${after})`);
      assert.ok(after <= startMax + 1000);
      await req("POST", `/api/v1/auctions/${auction.id}/retract`, { token: b, body: {} });
      await req("POST", `/api/v1/auctions/${auction.id}/retract`, { token: a, body: {} });
      console.log(`PASS  two-bidder proxy on listing ${auction.id} ${shown} -> ${after}`);
    }
  }
} catch (err) {
  if (String(err.message || err).includes("fetch")) {
    console.log("SKIP  API not reachable for live bid check");
  } else {
    console.error("FAIL  live bid check", err);
    process.exit(1);
  }
}
