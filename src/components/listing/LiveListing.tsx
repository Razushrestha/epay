"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { accountApi, apiBase, getToken } from "@/lib/account-api";
import { addToCart, loadWatchIds, toggleWatch } from "@/lib/commerce";
import { SaveToCollection } from "@/components/listing/SaveToCollection";
import { WatchlistIcon } from "@/components/commerce/WatchlistIcon";
import { DsrBars } from "@/components/seller/DsrBars";
import { AuthenticityBadge } from "@/components/catalog/AuthenticityBadge";
import { SimilarItemsAd } from "@/components/listing/SimilarItemsAd";
import { messageSendError } from "@/lib/message-policy";
import { NEPAL_DELIVERY_FEE } from "@/lib/shipping";
import { AuctionEndOverlay } from "@/components/listing/AuctionEndOverlay";
import { shareOrCopyLink } from "@/lib/share";

type Listing = {
  id: number;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  format: string;
  price: number | null;
  quantity: number;
  status: string;
  allow_best_offer?: boolean;
  auto_accept_price?: number | null;
  seller_id: number;
  seller_public_id?: string | null;
  seller_username?: string | null;
  seller_full_name?: string | null;
  seller_email?: string | null;
  seller_avatar?: string | null;
  seller_created_at?: string | null;
  seller_account_type?: string | null;
  seller_country?: string | null;
  seller_feedback_score?: number | null;
  positive_count?: number | null;
  neutral_count?: number | null;
  negative_count?: number | null;
  can_purchase?: boolean;
  purchase_block?: string | null;
  moderation_status?: string | null;
  category_name?: string;
  category_slug?: string;
  brand_name?: string | null;
  brand_is_verified?: boolean | null;
  condition_name?: string;
  condition_slug?: string | null;
  condition_description?: string | null;
  shipping_free?: boolean;
  shipping_cost?: number;
  shipping_additional?: number | null;
  compare_at?: number | null;
  item_location?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  auction_start_price?: number | null;
  auction_current_price?: number | null;
  auction_bid_count?: number | null;
  auction_ends_at?: string | null;
  has_reserve?: boolean | null;
  reserve_met?: boolean | null;
  available?: number | null;
  reserved?: number | null;
  temporarily_unavailable?: boolean | null;
  reserved_until?: string | null;
  photos?: { url: string; thumbnail_url?: string | null; is_primary?: boolean }[] | null;
  variations?: { id: number; name: string; options: { id: number; value: string; photo_url?: string | null }[] | null }[] | null;
  skus?: { id: number; combination: Record<string, string>; price: number | null; quantity: number }[] | null;
  specifics?: Record<string, string> | null;
  questions?: { id: number; question: string; answer: string | null; created_at: string; answered_at?: string | null; asker?: string }[] | null;
  dsr?: { count: number; item: number | null; communication: number | null; shipping_time: number | null; shipping_cost: number | null } | null;
};

type Bid = { amount: number; created_at: string; bidder: string };
type Tab = "overview" | "shipping" | "seller" | "reviews" | "qa";
type SimilarItem = {
  id: number;
  title: string;
  price: number | null;
  auction_current_price?: number | null;
  primary_photo: string | null;
};

function money(n: number) {
  return `NPR ${Number(n || 0).toLocaleString("en-NP")}`;
}

function prettyTitle(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1));
}

function endTimeMs(iso?: string | null) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Live auction remaining time. Always includes seconds so the UI visibly ticks. */
function countdown(iso?: string | null, _tick = 0) {
  const end = endTimeMs(iso);
  if (!end) return "-";
  const ms = end - Date.now();
  if (ms <= 0) return "Ended";
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return `${d}d ${h}h ${pad(m)}m ${pad(s)}s`;
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`;
  return `${m}m ${pad(s)}s`;
}

function clockLine(iso?: string | null, tick = 0, ready = false) {
  if (!ready) return "…";
  return countdown(iso, tick);
}

function postedAgo(iso?: string | null) {
  if (!iso) return "-";
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  if (days < 1) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function Icon({
  name,
  className,
}: {
  name: "chevron" | "heart" | "share" | "truck" | "pin" | "lock" | "return" | "badge" | "box" | "tag" | "grid" | "clock" | "star" | "check" | "chat" | "cart" | "bookmark";
  className?: string;
}) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  if (name === "star") {
    return (
      <svg width="14" height="14" viewBox="0 0 20 20" className={className} aria-hidden>
        <path fill="currentColor" d="m10 1.8 2.4 5.2 5.7.7-4.2 3.9 1.1 5.6L10 14.6 4.9 17.2l1.1-5.6L1.9 7.7l5.7-.7L10 1.8z" />
      </svg>
    );
  }
  if (name === "chevron") return <svg {...common}><path d="m9 6 6 6-6 6" /></svg>;
  if (name === "heart") return <svg {...common}><path d="M12 21s-7-4.4-9.5-8.2C.6 9.7 2.2 6 5.8 6c2 0 3.3 1.2 4.2 2.4C10.9 7.2 12.2 6 14.2 6c3.6 0 5.2 3.7 3.3 6.8C19 16.6 12 21 12 21Z" /></svg>;
  if (name === "share") return <svg {...common}><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14" /></svg>;
  if (name === "truck") return <svg {...common}><path d="M3 7h11v10H3zM14 11h4l3 3v3h-7zM7 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" /></svg>;
  if (name === "pin") return <svg {...common}><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.2" /></svg>;
  if (name === "lock") return <svg {...common}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
  if (name === "return") return <svg {...common}><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></svg>;
  if (name === "badge") return <svg {...common}><path d="M12 3 14.5 8.5 21 9.5 16.5 14l1 6.5L12 17.8 6.5 20.5l1-6.5L3 9.5 9.5 8.5 12 3Z" /></svg>;
  if (name === "box") return <svg {...common}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 18V12m8-4.5L12 12 4 7.5" /></svg>;
  if (name === "tag") return <svg {...common}><path d="M20 13 11 4H4v7l9 9 7-7Z" /><circle cx="7.5" cy="7.5" r="1" /></svg>;
  if (name === "grid") return <svg {...common}><path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" /></svg>;
  if (name === "clock") return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  if (name === "check") return <svg {...common}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
  if (name === "cart") {
    return (
      <svg {...common}>
        <circle cx="9" cy="20" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="17" cy="20" r="1.3" fill="currentColor" stroke="none" />
        <path d="M3 4h2l2.2 11h10.3a1 1 0 0 0 1-.8L21 8H7" />
      </svg>
    );
  }
  if (name === "bookmark") return <svg {...common}><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-3.2L6 20V5a1 1 0 0 1 1-1Z" /></svg>;
  return <svg {...common}><path d="M4 6h16v12H7l-3 3V6Z" /></svg>;
}

function Trust({ icon, children }: { icon: Parameters<typeof Icon>[0]["name"]; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#5b6780]">
      <span className="text-[#8a94a6]">
        <Icon name={icon} />
      </span>
      {children}
    </span>
  );
}

export function LiveListing({ listing }: { listing: Listing }) {
  const router = useRouter();
  const bidInputRef = useRef<HTMLInputElement>(null);
  const photos = (listing.photos || [])
    .map((p) => p.url || p.thumbnail_url)
    .filter(Boolean) as string[];
  const thumbs = (listing.photos || []).map((p) => p.thumbnail_url || p.url).filter(Boolean) as string[];
  const [index, setIndex] = useState(0);
  const heroZoomRef = useRef<HTMLDivElement>(null);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const [heroZoom, setHeroZoom] = useState<{
    lensX: number;
    lensY: number;
    lensW: number;
    lensH: number;
    imgLeft: number;
    imgTop: number;
    imgW: number;
    imgH: number;
    paneW: number;
    paneH: number;
  } | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [price, setPrice] = useState(Number(listing.auction_current_price || listing.auction_start_price || listing.price || 0));
  const [bids, setBids] = useState<Bid[]>([]);
  const [bidCount, setBidCount] = useState(Number(listing.auction_bid_count || 0));
  const [endsAt, setEndsAt] = useState(listing.auction_ends_at);
  const [listingStatus, setListingStatus] = useState(listing.status);
  const [wasBidder, setWasBidder] = useState(false);
  const [endPhase, setEndPhase] = useState<"countdown" | "winner" | "outbid" | null>(null);
  const endOverlayShown = useRef(false);
  const [increment, setIncrement] = useState(1);
  const [maxBid, setMaxBid] = useState("");
  const [offer, setOffer] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [following, setFollowing] = useState(false);
  const [qty, setQty] = useState(1);
  const [youLead, setYouLead] = useState(false);
  const [canRetract, setCanRetract] = useState(false);
  const [reserveMet, setReserveMet] = useState(Boolean(listing.reserve_met));
  const [youHighMax, setYouHighMax] = useState(0);
  const [bidBusy, setBidBusy] = useState(false);
  const [watchBusy, setWatchBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [tick, setTick] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [dest, setDest] = useState("");
  const [quote, setQuote] = useState<{ amount: number; label: string; combinedAdditional?: number } | null>(null);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const [questions, setQuestions] = useState(listing.questions || []);
  const [askText, setAskText] = useState("");
  const [answerDraft, setAnswerDraft] = useState<Record<number, string>>({});
  const [qaBusy, setQaBusy] = useState(false);
  const [answerPublic, setAnswerPublic] = useState<Record<number, boolean>>({});
  const isAuction = listing.format === "auction" || listing.format === "both";
  const isFixed = listing.format === "fixed";
  const live = listingStatus === "active";
  const verifiedForSale = listing.can_purchase !== false;
  const variations = (listing.variations || []).filter((v) => v.options?.length);
  const selectedSku = (listing.skus || []).find((sku) =>
    variations.every((v) => sku.combination?.[v.name] === picked[v.name]),
  );
  const stock = selectedSku?.quantity ?? listing.quantity ?? 1;
  const available = listing.available ?? stock;
  const held = Boolean(listing.temporarily_unavailable) || (stock > 0 && available < 1);
  const maxBuy = Math.max(0, Math.min(Number(stock) || 0, Number(available) || 0));
  const sellerName = listing.seller_username || listing.seller_full_name || "Seller";
  const sellerHref = `/seller/${encodeURIComponent(listing.seller_username || listing.seller_public_id || String(listing.seller_id))}`;
  const title = prettyTitle(listing.title);
  const location = listing.item_location?.trim() || listing.seller_country || "Kathmandu, Nepal";
  const reviews = Number(listing.positive_count || 0) + Number(listing.neutral_count || 0) + Number(listing.negative_count || 0);
  const positive = reviews > 0 ? Math.round(Number(listing.seller_feedback_score || 0)) : null;
  const rating = reviews > 0 ? Math.max(1, Math.round((Number(positive) / 20) * 10) / 10) : null;
  const compareAt = Number(listing.compare_at || 0);
  const memberYear = listing.seller_created_at ? new Date(listing.seller_created_at).getFullYear() : 2026;
  const visibleThumbs = thumbs.slice(0, 4);
  const extraThumbs = Math.max(0, thumbs.length - 4);

  useEffect(() => {
    setQty((n) => {
      if (maxBuy < 1) return 1;
      return Math.min(Math.max(1, n), maxBuy);
    });
  }, [maxBuy]);

  useEffect(() => {
    loadWatchIds().then((ids) => setSaved(ids.has(listing.id)));
    fetch(`${apiBase}/api/v1/listings/${listing.id}/similar`)
      .then((res) => res.json())
      .then((body) => setSimilar(body.listings || []))
      .catch(() => setSimilar([]));
  }, [listing.id]);

  useEffect(() => {
    if (!getToken()) return;
    accountApi<{ user: { username?: string | null; email?: string | null } }>("/api/v1/account")
      .then((body) => {
        const mine =
          (body.user.username && listing.seller_username && body.user.username === listing.seller_username) ||
          (body.user.email && listing.seller_email && body.user.email === listing.seller_email);
        setIsOwner(Boolean(mine));
      })
      .catch(() => undefined);
    if (listing.seller_id) {
      accountApi<{ following: boolean }>(`/api/v1/account/follow/${listing.seller_id}`)
        .then((body) => setFollowing(Boolean(body.following)))
        .catch(() => undefined);
    }
  }, [listing.id, listing.seller_id, listing.seller_username, listing.seller_email]);

  useEffect(() => {
    if (!getToken()) return;
    fetch(`${apiBase}/api/v1/listings/${listing.id}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    }).catch(() => undefined);
  }, [listing.id]);

  const [clockReady, setClockReady] = useState(false);
  const youLeadRef = useRef(false);
  const wasBidderRef = useRef(false);
  const isOwnerRef = useRef(false);
  youLeadRef.current = youLead;
  wasBidderRef.current = wasBidder;
  isOwnerRef.current = isOwner;

  useEffect(() => {
    setClockReady(true);
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  function applyAuctionSnap(snap: {
    listing?: Partial<Listing> | null;
    bids?: Bid[];
    bidCount?: number;
    increment?: number;
    youLead?: boolean;
    youHighMax?: number;
    youParticipated?: boolean;
    canRetract?: boolean;
  } | null | undefined) {
    if (!snap) return;
    if (snap.listing) {
      setPrice(Number(snap.listing.auction_current_price || listing.auction_start_price || 0));
      setBidCount(Number(snap.listing.auction_bid_count ?? snap.bidCount ?? 0));
      if (snap.listing.status) setListingStatus(snap.listing.status);
      if (snap.listing.auction_ends_at) {
        const next = endTimeMs(snap.listing.auction_ends_at);
        setEndsAt((prev) => {
          const prevMs = endTimeMs(prev);
          if (!prevMs) return snap.listing?.auction_ends_at || prev;
          if (next > prevMs + 400) return snap.listing?.auction_ends_at || prev;
          return prev;
        });
      }
      if (typeof snap.listing.reserve_met === "boolean") setReserveMet(snap.listing.reserve_met);
    } else if (typeof snap.bidCount === "number") {
      setBidCount(snap.bidCount);
    }
    if (snap.bids) setBids(snap.bids);
    if (snap.increment) setIncrement(snap.increment);
    if (typeof snap.youLead === "boolean") {
      setYouLead(snap.youLead);
      if (snap.youLead) setWasBidder(true);
      if (!snap.youLead) setYouHighMax(0);
    }
    if (typeof snap.youHighMax === "number") {
      setYouHighMax(snap.youHighMax);
      if (snap.youHighMax > 0) setWasBidder(true);
    }
    if (typeof snap.canRetract === "boolean") setCanRetract(snap.canRetract);
    if (snap.youParticipated) setWasBidder(true);
  }

  function refreshAuction() {
    return accountApi<{
      listing: Listing;
      bids: Bid[];
      increment: number;
      youLead?: boolean;
      youHighMax?: number;
      youParticipated?: boolean;
      canRetract?: boolean;
    }>(`/api/v1/auctions/${listing.id}`).then((snap) => applyAuctionSnap(snap));
  }

  useEffect(() => {
    if (!isAuction) return;
    let cancelled = false;
    const pull = () => {
      if (cancelled || document.hidden) return;
      refreshAuction().catch(() => undefined);
    };
    pull();
    const poll = window.setInterval(pull, 2000);
    const onVis = () => {
      if (!document.hidden) pull();
    };
    document.addEventListener("visibilitychange", onVis);
    const url = `${apiBase}/api/v1/auctions/${listing.id}/stream`;
    const es = new EventSource(url);
    es.addEventListener("bid", (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        applyAuctionSnap(payload);
      } catch {
        /* ignore */
      }
      pull();
    });
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
      es.close();
    };
  }, [listing.id, isAuction]);

  const minNext = useMemo(() => {
    if (youLead && youHighMax > 0) return youHighMax + 1;
    if (bidCount > 0) return price + increment;
    return Math.max(Number(listing.auction_start_price || 0), 1);
  }, [youLead, youHighMax, bidCount, price, increment, listing.auction_start_price]);
  const variationPhoto = variations
    .flatMap((v) => (v.options || []).map((opt) => ({ name: v.name, value: opt.value, photo: opt.photo_url })))
    .find((opt) => picked[opt.name] === opt.value && opt.photo)?.photo;
  const hero = variationPhoto || photos[index] || thumbs[index] || "/logo.png";
  const displayPrice = isAuction ? price : Number(selectedSku?.price ?? listing.price ?? 0);
  const showWas = compareAt > displayPrice && compareAt > 0;
  const off = showWas ? Math.round(((compareAt - displayPrice) / compareAt) * 100) : 0;
  const remainingLabel = clockLine(endsAt, tick, clockReady);
  const auctionEnded =
    isAuction &&
    (["ended", "sold"].includes(listingStatus) ||
      (clockReady && endTimeMs(endsAt) > 0 && Date.now() >= endTimeMs(endsAt)));
  const biddingOpen = live && !auctionEnded;

  useEffect(() => {
    if (!isAuction || !auctionEnded || endOverlayShown.current) return;
    endOverlayShown.current = true;
    setEndPhase("countdown");
  }, [auctionEnded, isAuction]);

  async function quoteShipping() {
    setQuoteBusy(true);
    try {
      const res = await fetch(
        `${apiBase}/api/v1/listings/${listing.id}/shipping?destination=${encodeURIComponent(dest)}`,
      );
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not quote shipping");
      setQuote(body);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not quote shipping");
    } finally {
      setQuoteBusy(false);
    }
  }

  function step(direction: number) {
    if (photos.length < 2) return;
    setIndex((current) => (current + direction + photos.length) % photos.length);
  }

  function moveHeroZoom(event: MouseEvent<HTMLDivElement>) {
    if (typeof window !== "undefined" && window.matchMedia("(hover: none)").matches) return;
    const box = heroZoomRef.current;
    const img = heroImgRef.current;
    if (!box || !img?.naturalWidth || !img.naturalHeight) return;
    const rect = box.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return;
    const styles = window.getComputedStyle(img);
    const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
    const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    const contentW = Math.max(1, img.clientWidth - padX);
    const contentH = Math.max(1, img.clientHeight - padY);
    const scale = Math.min(contentW / img.naturalWidth, contentH / img.naturalHeight);
    const imgW = img.naturalWidth * scale;
    const imgH = img.naturalHeight * scale;
    const imgBox = img.getBoundingClientRect();
    const imgLeft = imgBox.left - rect.left + (parseFloat(styles.paddingLeft) || 0) + (contentW - imgW) / 2;
    const imgTop = imgBox.top - rect.top + (parseFloat(styles.paddingTop) || 0) + (contentH - imgH) / 2;
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (px < imgLeft || py < imgTop || px > imgLeft + imgW || py > imgTop + imgH) {
      setHeroZoom(null);
      return;
    }
    const paneW = rect.width;
    const paneH = rect.height;
    const zoom = 2.5;
    let lensW = paneW / zoom;
    let lensH = paneH / zoom;
    if (lensW > imgW) {
      lensW = imgW;
      lensH = imgW * (paneH / paneW);
    }
    if (lensH > imgH) {
      lensH = imgH;
      lensW = imgH * (paneW / paneH);
    }
    const lensX = Math.max(0, Math.min(imgW - lensW, px - imgLeft - lensW / 2));
    const lensY = Math.max(0, Math.min(imgH - lensH, py - imgTop - lensH / 2));
    setHeroZoom({ lensX, lensY, lensW, lensH, imgLeft, imgTop, imgW, imgH, paneW, paneH });
  }

  async function share() {
    try {
      const result = await shareOrCopyLink({ title, text: title, url: window.location.href });
      if (result === "cancelled") return;
      setCopied(true);
      if (result === "copied") setNotice("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setNotice("Could not share this listing. Copy the page link instead.");
    }
  }

  function requireAuth() {
    if (getToken()) return true;
    router.push(`/login?redirect=/listing/${listing.id}`);
    return false;
  }

  async function placeBid(forcedAmount?: number) {
    if (isOwner) {
      setNotice("Sellers cannot bid on their own item.");
      return;
    }
    if (!verifiedForSale) {
      setNotice(listing.purchase_block || "This auction is not verified for bidding yet.");
      return;
    }
    if (!requireAuth()) return;
    if (endsAt && new Date(endsAt).getTime() <= Date.now()) {
      setNotice("This auction has ended.");
      return;
    }
    const typed = Number(String(maxBid).replace(/,/g, "") || minNext);
    const amount = forcedAmount != null ? Number(forcedAmount) : typed;
    if (!Number.isFinite(amount) || amount < minNext) {
      setNotice(`Enter a bid of at least ${money(minNext)}.`);
      bidInputRef.current?.focus();
      return;
    }
    setBidBusy(true);
    try {
      const body = await accountApi<{
        youLead?: boolean;
        youHighMax?: number;
        listing?: Listing;
        bids?: Bid[];
        increment?: number;
      }>(`/api/v1/auctions/${listing.id}/bid`, {
        method: "POST",
        body: JSON.stringify({ maxAmount: amount, amount }),
      });
      applyAuctionSnap({
        ...body,
        youLead: Boolean(body.youLead),
        youHighMax: body.youLead ? Number(body.youHighMax || amount) : 0,
        canRetract: true,
      });
      setMaxBid("");
      setNotice(
        body.youLead
          ? `You are the high bidder. Current bid ${money(Number(body.listing?.auction_current_price || amount))}.`
          : "Your bid was placed, but another bidder still leads. Bid higher to take the lead.",
      );
    } finally {
      setBidBusy(false);
    }
  }

  async function retractBid() {
    if (!requireAuth()) return;
    setBidBusy(true);
    try {
      const body = await accountApi<{ listing?: Listing; bids?: Bid[]; increment?: number }>(
        `/api/v1/auctions/${listing.id}/retract`,
        { method: "POST", body: "{}" },
      );
      applyAuctionSnap({ ...body, youLead: false, canRetract: false });
      setNotice("Bid retracted. You can bid again.");
    } finally {
      setBidBusy(false);
    }
  }

  async function sendOffer() {
    if (!requireAuth()) return;
    const body = await accountApi<{ data?: { status?: string } }>("/api/v1/offers", {
      method: "POST",
      body: JSON.stringify({ listingId: listing.id, amount: Number(offer) }),
    });
    const status = body?.data?.status;
    if (status === "auto_accepted") setNotice("Offer accepted. Pay now to complete the purchase.");
    else if (status === "auto_declined") setNotice("Offer declined. It was below the seller's auto-decline amount.");
    else setNotice("Offer sent. The seller has 48 hours to respond.");
    setOffer("");
  }

  async function contactSeller() {
    if (isOwner) {
      router.push("/account?tab=messages");
      return;
    }
    if (!requireAuth()) return;
    if (!message.trim()) {
      setNotice("Write a question for the seller first.");
      return;
    }
    const blocked = messageSendError(message);
    if (blocked) {
      setNotice(blocked);
      return;
    }
    setMessageBusy(true);
    try {
      const convo = await accountApi<{ data: { id: number } }>("/api/v1/conversations", {
        method: "POST",
        body: JSON.stringify({ sellerId: listing.seller_id, listingId: listing.id, subject: listing.title }),
      });
      await accountApi(`/api/v1/conversations/${convo.data.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: message.trim() }),
      });
      setMessage("");
      setNotice("Message sent. Opening your inbox…");
      router.push("/account?tab=messages");
    } finally {
      setMessageBusy(false);
    }
  }

  async function askQuestion() {
    if (!requireAuth()) return;
    if (askText.trim().length < 10) {
      setNotice("Questions need at least 10 characters.");
      return;
    }
    const blocked = messageSendError(askText);
    if (blocked) {
      setNotice(blocked);
      return;
    }
    setQaBusy(true);
    try {
      const body = await accountApi<{ question: { id: number; question: string; created_at: string } }>(
        `/api/v1/listings/${listing.id}/question`,
        { method: "POST", body: JSON.stringify({ question: askText.trim() }) },
      );
      setQuestions((current) => [
        { id: body.question.id, question: body.question.question, answer: null, created_at: body.question.created_at, asker: "You" },
        ...current,
      ]);
      setAskText("");
      setNotice("Question posted. The seller will answer on this page.");
      setTab("qa");
    } finally {
      setQaBusy(false);
    }
  }

  async function answerQuestion(id: number) {
    const answer = String(answerDraft[id] || "").trim();
    if (!answer) return;
    const blocked = messageSendError(answer);
    if (blocked) {
      setNotice(blocked);
      return;
    }
    setQaBusy(true);
    try {
      await accountApi(`/api/v1/listings/questions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ answer, public: answerPublic[id] !== false }),
      });
      setQuestions((current) =>
        current.map((q) => (q.id === id ? { ...q, answer, answered_at: new Date().toISOString() } : q)),
      );
      setAnswerDraft((current) => ({ ...current, [id]: "" }));
      setNotice("Answer posted.");
    } finally {
      setQaBusy(false);
    }
  }

  async function buyNow() {
    if (isOwner) {
      router.push(`/sell/edit/${listing.id}`);
      return;
    }
    if (!verifiedForSale) {
      setNotice(listing.purchase_block || "This item is not verified for sale yet.");
      return;
    }
    if (!requireAuth()) return;
    if (variations.length && !selectedSku) {
      setNotice("Select size and color first.");
      return;
    }
    await addToCart({
      listingId: listing.id,
      quantity: Math.min(qty, Math.max(1, maxBuy)),
      title: listing.title,
      photo: photos[0] ?? null,
      price: Number(selectedSku?.price ?? listing.price ?? 0),
      seller: sellerName,
      variationSkuId: selectedSku?.id ?? null,
    });
    window.location.href = "/cart";
  }

  async function saveWatch() {
    if (!requireAuth()) return;
    const currently = saved;
    setWatchBusy(true);
    try {
      await toggleWatch({
        listingId: listing.id,
        saved: currently,
        title: listing.title,
        photo: photos[0] ?? null,
        price: Number(listing.price || price),
      });
      setSaved(!currently);
      setNotice(currently ? "Removed from your watchlist." : "Saved to your watchlist.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update watchlist");
    } finally {
      setWatchBusy(false);
    }
  }

  async function toggleFollow() {
    if (isOwner) {
      router.push(`/seller/${encodeURIComponent(sellerName)}`);
      return;
    }
    if (!requireAuth()) return;
    setFollowBusy(true);
    try {
      const next = !following;
      await accountApi("/api/v1/account/follow", {
        method: next ? "POST" : "DELETE",
        body: JSON.stringify({ sellerId: listing.seller_id }),
      });
      setFollowing(next);
      setNotice(next ? `You are following ${sellerName}.` : `Unfollowed ${sellerName}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update follow");
    } finally {
      setFollowBusy(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "qa", label: `Q&A${questions.length ? ` (${questions.length})` : ""}` },
    { id: "shipping", label: "Shipping & Returns" },
    { id: "seller", label: "Seller Info" },
    { id: "reviews", label: "Reviews" },
  ];

  return (
    <>
      <AuctionEndOverlay
        phase={endPhase}
        onDone={() => {
          if (endPhase === "countdown") {
            if (isOwnerRef.current) setEndPhase(null);
            else if (youLeadRef.current) setEndPhase("winner");
            else if (wasBidderRef.current) setEndPhase("outbid");
            else setEndPhase(null);
            return;
          }
          setEndPhase(null);
        }}
      />
      <main className="bg-white">
        <div className="page-shell py-4 lg:py-5">
          <nav className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#8b93a1]" aria-label="Breadcrumb">
            <Link href="/" className="font-medium text-[#3665f3] hover:underline">Home</Link>
            <Icon name="chevron" className="text-[#c5cedb]" />
            <Link href={`/categories/${listing.category_slug || "antiques-collectibles"}`} className="font-medium text-[#3665f3] hover:underline">
              {listing.category_name || "Antiques & Collectibles"}
            </Link>
            <Icon name="chevron" className="text-[#c5cedb]" />
            <span className="max-w-[280px] truncate text-[#5b6780]">{title}</span>
          </nav>

          <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)_minmax(300px,340px)]">
            <section>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[76px_minmax(0,1fr)]">
                <div className="flex flex-row gap-2 overflow-x-auto sm:flex-col sm:overflow-visible">
                  {(visibleThumbs.length ? visibleThumbs : [hero]).map((src, i) => {
                    const last = i === visibleThumbs.length - 1 && extraThumbs > 0;
                    return (
                      <button
                        key={`${src}-${i}`}
                        type="button"
                        onClick={() => setIndex(last ? 4 : i)}
                        className={`listing-photo-frame relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-xl border-2 bg-white sm:h-[72px] sm:w-[72px] ${index === i ? "border-[#3665f3]" : "border-[#e6ebf2]"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="h-full w-full object-contain p-1" />
                        {last ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[13px] font-semibold text-white">+{extraThumbs}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className={`relative ${heroZoom ? "z-40" : ""}`}>
                <div
                  ref={heroZoomRef}
                  className="listing-photo-frame listing-hero-zoom relative h-[240px] cursor-crosshair overflow-hidden rounded-2xl border border-[#e7eef8] bg-[linear-gradient(145deg,#f4f8ff_0%,#e7f0ff_42%,#f8fbff_100%)] sm:h-[420px] lg:h-[460px]"
                  onMouseMove={moveHeroZoom}
                  onMouseLeave={() => setHeroZoom(null)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={heroImgRef}
                    src={hero}
                    alt={title}
                    className="h-full w-full object-contain p-4 sm:p-6"
                  />
                  {heroZoom ? (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute hidden border border-[#191970]/40 bg-[#b7d0ff]/35 lg:block"
                      style={{
                        left: heroZoom.imgLeft + heroZoom.lensX,
                        top: heroZoom.imgTop + heroZoom.lensY,
                        width: heroZoom.lensW,
                        height: heroZoom.lensH,
                      }}
                    />
                  ) : null}
                  <div className="absolute right-3 top-3 z-10 flex gap-2">
                    <button type="button" aria-label={saved ? "Remove from watchlist" : "Add to watchlist"} onClick={() => saveWatch().catch(() => undefined)} className={`flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md ${saved ? "text-[#e53238]" : "text-[#0f1c3f]"}`}>
                      <WatchlistIcon saved={saved} size={18} />
                    </button>
                    <button
                      type="button"
                      aria-label={copied ? "Copied" : "Share"}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void share();
                      }}
                      className="relative z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f1c3f] shadow-md"
                    >
                      <Icon name={copied ? "check" : "share"} />
                    </button>
                  </div>
                  {photos.length > 1 ? (
                    <>
                      <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className="absolute left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#0f1c3f] shadow-md">
                        <span className="rotate-180"><Icon name="chevron" /></span>
                      </button>
                      <button type="button" aria-label="Next photo" onClick={() => step(1)} className="absolute right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#0f1c3f] shadow-md">
                        <Icon name="chevron" />
                      </button>
                    </>
                  ) : null}
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white">
                    {Math.min(index + 1, Math.max(photos.length, 1))}/{Math.max(photos.length, 1)}
                  </span>
                </div>
                {heroZoom ? (
                  <div
                    aria-hidden
                    className="listing-hero-zoom-pane pointer-events-none absolute left-[calc(100%+14px)] top-0 z-50 hidden overflow-hidden rounded-2xl border border-[#d5dee9] bg-white shadow-[0_16px_48px_rgba(15,28,63,0.22)] lg:block"
                    style={{ width: heroZoom.paneW, height: heroZoom.paneH }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={hero}
                      alt=""
                      style={{
                        position: "absolute",
                        width: (heroZoom.imgW / heroZoom.lensW) * heroZoom.paneW,
                        height: (heroZoom.imgH / heroZoom.lensH) * heroZoom.paneH,
                        left: -(heroZoom.lensX / heroZoom.imgW) * ((heroZoom.imgW / heroZoom.lensW) * heroZoom.paneW),
                        top: -(heroZoom.lensY / heroZoom.imgH) * ((heroZoom.imgH / heroZoom.lensH) * heroZoom.paneH),
                        maxWidth: "none",
                        maxHeight: "none",
                      }}
                    />
                  </div>
                ) : null}
                </div>
              </div>

              <div className="mt-5 flex gap-5 overflow-x-auto border-b border-[#e8eef5]">
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className="shrink-0 border-b-2 pb-2.5 text-[13.5px] font-semibold"
                    style={{
                      borderColor: tab === item.id ? "#3665f3" : "transparent",
                      color: tab === item.id ? "#3665f3" : "#6b7587",
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="min-w-0 pt-1">
              {tab === "overview" ? (
                <>
                  <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0f1c3f] sm:text-[28px]">{title}</h1>
                  {listing.condition_name ? (
                    <span
                      className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                        listing.condition_slug === "refurbished"
                          ? "bg-[#e6f7f4] text-[#0f766e]"
                          : listing.condition_slug === "new"
                            ? "bg-[#e8f8ee] text-[#16a34a]"
                            : listing.condition_slug === "for-parts"
                              ? "bg-[#f4f4f5] text-[#3f3f46]"
                              : "bg-[#eef4ff] text-[#1d4ed8]"
                      }`}
                    >
                      {listing.condition_name}
                    </span>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-end gap-2.5">
                    <div>
                      {isAuction ? (
                        <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-[#6b7587]">
                          {bidCount > 0 ? "Current bid" : "Starting price"}
                        </p>
                      ) : null}
                      <p className="text-[30px] font-extrabold leading-none text-[#0f1c3f]">{money(displayPrice)}</p>
                    </div>
                    {showWas ? <p className="text-[15px] text-[#98a2b3] line-through">{money(compareAt)}</p> : null}
                    {off > 0 ? <span className="text-[13px] font-semibold text-[#16a34a]">{off}% OFF</span> : null}
                  </div>
                  {isAuction ? (
                    <p className="mt-2 text-[13px] font-semibold text-[#e53238]" data-tick={tick}>
                      {bidCount} bids · {auctionEnded || remainingLabel === "Ended" ? "Ended" : `${remainingLabel} left`}
                    </p>
                  ) : null}
                  {isAuction && listing.has_reserve ? (
                    <p className="mt-1 text-[12.5px] text-[#6b7587]">
                      {reserveMet ? "Reserve met" : "Reserve not met"}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                    <Trust icon="truck">{`Delivery ${money(NEPAL_DELIVERY_FEE)} across Nepal`}</Trust>
                    <Trust icon="pin">{location}</Trust>
                    <Trust icon="lock">Secure payment</Trust>
                    <Trust icon="return">7-day returns</Trust>
                    <Trust icon="badge">Verified seller</Trust>
                  </div>

                  <h2 className="mt-7 text-[15px] font-bold text-[#0f1c3f]">Key details</h2>
                  <dl className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                    {[
                      { icon: "box" as const, label: "Condition", value: listing.condition_name || "Used" },
                      ...(listing.condition_description
                        ? [{ icon: "check" as const, label: "Seller notes", value: listing.condition_description }]
                        : []),
                      {
                        icon: "tag" as const,
                        label: "Brand",
                        value: listing.brand_name || "N/A",
                        authentic: Boolean(listing.brand_is_verified && listing.brand_name),
                      },
                      { icon: "grid" as const, label: "Category", value: listing.category_name || "N/A" },
                      { icon: "clock" as const, label: "Posted", value: postedAgo(listing.published_at || listing.created_at) },
                      ...Object.entries(listing.specifics || {})
                        .filter(([, value]) => String(value || "").trim())
                        .map(([label, value]) => ({ icon: "tag" as const, label, value: String(value) })),
                    ].map((row) => (
                      <div key={row.label} className="flex items-start gap-3">
                        <span className="mt-0.5 text-[#8a94a6]"><Icon name={row.icon} /></span>
                        <div>
                          <dt className="text-[12px] text-[#8a94a6]">{row.label}</dt>
                          <dd className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-semibold text-[#0f1c3f]">
                            {row.value}
                            {"authentic" in row && row.authentic ? <AuthenticityBadge /> : null}
                          </dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-6 flex items-start gap-3 rounded-2xl bg-[#eef4ff] px-4 py-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#3665f3] text-white">
                      <Icon name="check" className="h-3 w-3" />
                    </span>
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#0f1c3f]">This item is covered by MeroAuction&apos;s Buyer Protection</p>
                      <p className="mt-0.5 text-[12.5px] text-[#5b6780]">
                        Shop with confidence.{" "}
                        <Link href="/buyer-protection" className="font-medium text-[#3665f3] hover:underline">Learn more</Link>
                      </p>
                    </div>
                  </div>

                  <h2 className="mt-7 text-[15px] font-bold text-[#0f1c3f]">Description</h2>
                  <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[#4b5563]">
                    {listing.description || listing.subtitle || "No description yet."}
                  </p>
                  {isAuction ? (
                    <div className="mt-8">
                      <h2 className="text-[15px] font-bold text-[#0f1c3f]">Bid history ({bidCount})</h2>
                      {bids.length ? (
                        <table className="mt-3 w-full text-left text-[13px]">
                          <thead>
                            <tr className="border-b border-[#e8eef5] text-[#8a94a6]">
                              <th className="pb-2 font-medium">Bidder</th>
                              <th className="pb-2 font-medium">Bid</th>
                              <th className="pb-2 font-medium">Time</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bids.map((bid, i) => (
                              <tr key={`${bid.created_at}-${i}`} className="border-b border-[#f3f6fa]">
                                <td className="py-2 text-[#0f1c3f]">{bid.bidder}</td>
                                <td className="py-2 font-semibold">{money(Number(bid.amount))}</td>
                                <td className="py-2 text-[#8a94a6]">{new Date(bid.created_at).toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p className="mt-2 text-[13px] text-[#8a94a6]">No bids yet. Be the first.</p>
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}

              {tab === "qa" ? (
                <div className="space-y-4 text-[14px] leading-relaxed text-[#4b5563]">
                  <h2 className="text-[18px] font-bold text-[#0f1c3f]">Questions and answers</h2>
                  {questions.length ? (
                    <ul className="space-y-3">
                      {questions.map((item) => (
                        <li key={item.id} className="rounded-2xl border border-[#e7eef6] p-3">
                          <p className="whitespace-pre-wrap break-words font-semibold text-[#0f1c3f]">Q: {item.question}</p>
                          <p className="mt-1 text-[12px] text-[#8a94a6]">{item.asker || "Member"} · {new Date(item.created_at).toLocaleDateString()}</p>
                          {item.answer ? (
                            <p className="mt-2 whitespace-pre-wrap break-words text-[#4b5563]">A: {item.answer}</p>
                          ) : isOwner ? (
                            <form
                              className="mt-2 space-y-2"
                              onSubmit={(e) => {
                                e.preventDefault();
                                answerQuestion(item.id).catch((err) => setNotice(err instanceof Error ? err.message : "Could not answer"));
                              }}
                            >
                              <div className="flex gap-2">
                                <input
                                  value={answerDraft[item.id] || ""}
                                  onChange={(e) => setAnswerDraft((current) => ({ ...current, [item.id]: e.target.value }))}
                                  placeholder="Write an answer"
                                  className="h-10 flex-1 rounded-full border border-[#e2e8f0] px-3"
                                />
                                <button className="h-10 rounded-full bg-[#3665f3] px-4 text-[13px] font-semibold text-white" disabled={qaBusy}>
                                  Answer
                                </button>
                              </div>
                              <label className="flex items-center gap-2 text-[12.5px] font-medium text-[#0f1c3f]">
                                <input
                                  type="checkbox"
                                  checked={answerPublic[item.id] !== false}
                                  onChange={(e) => setAnswerPublic((current) => ({ ...current, [item.id]: e.target.checked }))}
                                />
                                Post publicly
                              </label>
                            </form>
                          ) : (
                            <p className="mt-2 text-[13px] text-[#8a94a6]">Waiting for the seller.</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No questions yet. Ask the seller about this item.</p>
                  )}
                  {!isOwner ? (
                    <form
                      className="space-y-2 rounded-2xl border border-[#e7eef6] bg-[#f8fbff] p-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        askQuestion().catch((err) => setNotice(err instanceof Error ? err.message : "Could not post question"));
                      }}
                    >
                      <label className="text-[12.5px] font-semibold text-[#0f1c3f]">
                        Ask a public question
                        <textarea
                          value={askText}
                          onChange={(e) => setAskText(e.target.value)}
                          placeholder="Does this include the original charger?"
                          className="mt-1 min-h-20 w-full rounded-xl border border-[#e2e8f0] px-3 py-2 font-normal"
                        />
                      </label>
                      <button type="submit" disabled={qaBusy} className="h-10 rounded-full bg-[#3665f3] px-4 text-[13px] font-semibold text-white disabled:opacity-60">
                        {qaBusy ? "Posting…" : "Post question"}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}

              {tab === "shipping" ? (
                <div className="space-y-3 text-[14px] leading-relaxed text-[#4b5563]">
                  <h2 className="text-[18px] font-bold text-[#0f1c3f]">Shipping & Returns</h2>
                  <p>Delivery is NPR {NEPAL_DELIVERY_FEE} anywhere in Nepal, from {location}.</p>
                  <form
                    className="flex flex-wrap items-end gap-2 rounded-2xl border border-[#e7eef6] bg-[#f8fbff] p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      quoteShipping().catch(() => undefined);
                    }}
                  >
                    <label className="min-w-[180px] flex-1 text-[12.5px] font-semibold text-[#0f1c3f]">
                      Destination city
                      <input
                        value={dest}
                        onChange={(e) => setDest(e.target.value)}
                        placeholder="Pokhara, Nepal"
                        className="mt-1 h-10 w-full rounded-full border border-[#e2e8f0] px-3 font-normal"
                      />
                    </label>
                    <button type="submit" disabled={quoteBusy} className="h-10 rounded-full bg-[#3665f3] px-4 text-[13px] font-semibold text-white disabled:opacity-60">
                      {quoteBusy ? "Checking…" : "Calculate shipping"}
                    </button>
                  </form>
                  {quote ? (
                    <p className="text-[14px] font-semibold text-[#0f1c3f]">
                      {quote.label}: {quote.amount > 0 ? money(quote.amount) : "Free"}
                      {quote.combinedAdditional ? ` · extra item ${money(quote.combinedAdditional)}` : ""}
                    </p>
                  ) : null}
                  <p>Returns are accepted within 7 days if the item is not as described. MeroAuction Buyer Protection covers eligible orders.</p>
                  {isAuction ? (
                    <p>
                      {auctionEnded || remainingLabel === "Ended"
                        ? "This auction has ended."
                        : `This auction ends in ${remainingLabel}.`}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {tab === "seller" ? (
                <div className="space-y-3 text-[14px] leading-relaxed text-[#4b5563]">
                  <h2 className="text-[18px] font-bold text-[#0f1c3f]">Seller info</h2>
                  <p>
                    <Link href={`/seller/${encodeURIComponent(sellerName)}`} className="font-semibold text-[#3665f3] hover:underline">{sellerName}</Link>
                    {" "}has been a member since {memberYear}.
                  </p>
                  <p>{reviews ? `${positive}% positive feedback from ${reviews.toLocaleString()} reviews.` : "No reviews yet."}</p>
                  <p>Ships from {location}.</p>
                  <div className="pt-2">
                    <DsrBars dsr={listing.dsr} />
                  </div>
                </div>
              ) : null}

              {tab === "reviews" ? (
                <div className="space-y-3 text-[14px] leading-relaxed text-[#4b5563]">
                  <h2 className="text-[18px] font-bold text-[#0f1c3f]">Reviews</h2>
                  <p>{reviews ? `${reviews} seller reviews · ${positive}% positive.` : "No reviews on this seller yet."}</p>
                  <DsrBars dsr={listing.dsr} />
                </div>
              ) : null}
            </section>

            <aside className="space-y-3 lg:sticky lg:top-20">
              <div className="rounded-2xl border border-[#e7eef6] bg-white p-4 shadow-[0_8px_30px_-18px_rgba(15,28,63,0.25)]">
                <div className="flex items-start gap-3">
                  {listing.seller_avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={listing.seller_avatar} alt="" className="h-12 w-12 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e8eefc] text-[16px] font-extrabold text-[#3665f3]">
                      {sellerName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 font-bold text-[#0f1c3f]">
                      <Link href={sellerHref} className="truncate hover:underline">{sellerName}</Link>
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#3665f3] text-white" title="Verified">
                        <Icon name="check" className="h-2.5 w-2.5" />
                      </span>
                    </p>
                    <p className="text-[12px] text-[#8a94a6]">Member since {memberYear}</p>
                  </div>
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={() => toggleFollow().catch((err) => setNotice(err instanceof Error ? err.message : "Could not follow"))}
                    className="h-8 rounded-full border border-[#3665f3] px-3.5 text-[12.5px] font-semibold text-[#3665f3] disabled:opacity-60"
                  >
                    {isOwner ? "Your shop" : followBusy ? "…" : following ? "Following" : "Follow"}
                  </button>
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-[#5b6780]">
                  {rating != null ? (
                    <>
                      <span className="text-[#f5b400]"><Icon name="star" /></span>
                      <span className="font-semibold text-[#0f1c3f]">{rating.toFixed(1)}</span>
                      <span>({reviews.toLocaleString()} reviews)</span>
                      <span className="text-[#16a34a]">· {positive}% positive feedback</span>
                    </>
                  ) : (
                    <span>New seller · no reviews yet</span>
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-[#e7eef6] bg-white p-5 shadow-[0_8px_30px_-18px_rgba(15,28,63,0.25)]">
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    {isAuction ? (
                      <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-[#6b7587]">
                        {bidCount > 0 ? "Current bid" : "Starting price"}
                      </p>
                    ) : null}
                    <p className="text-[26px] font-extrabold leading-none text-[#0f1c3f]">{money(displayPrice)}</p>
                  </div>
                  {showWas ? <p className="text-[13px] text-[#98a2b3] line-through">{money(compareAt)}</p> : null}
                  {off > 0 ? <span className="text-[12.5px] font-semibold text-[#16a34a]">{off}% OFF</span> : null}
                </div>
                {isAuction ? (
                  <p className="mt-2 text-[13.5px] font-semibold text-[#e53238]" data-tick={tick}>
                    {auctionEnded || remainingLabel === "Ended" ? "Time left: Ended" : `Time left: ${remainingLabel}`}
                  </p>
                ) : null}
                {auctionEnded && youLead && !isOwner ? (
                  <p className="mt-3 rounded-xl bg-[#e8f8ee] px-3 py-2 text-[14px] font-extrabold text-[#159947]">
                    Congratulations, you won the bid
                  </p>
                ) : null}
                {auctionEnded && wasBidder && !youLead && !isOwner ? (
                  <p className="mt-3 text-center text-[72px] leading-none" title="You were outbid">
                    😢
                  </p>
                ) : null}
                {isAuction && listing.has_reserve ? (
                  <p className="mt-1 text-[12.5px] text-[#6b7587]">
                    {reserveMet ? "Reserve met" : "Reserve not met"}
                  </p>
                ) : null}
                <p className="mt-2 text-[13px] text-[#0f1c3f]">Delivery {money(NEPAL_DELIVERY_FEE)} across Nepal</p>
                {!live ? <p className="mt-2 text-[13px] font-semibold text-[#e53238]">This listing has ended.</p> : null}
                <button type="button" className="mt-1 text-[12.5px] font-semibold text-[#3665f3] hover:underline" onClick={() => setTab("shipping")}>
                  Calculate shipping to your city
                </button>

                {notice ? (
                  <p
                    className={`mt-3 rounded-xl px-3 py-2 text-[13px] ${
                      /available in stock/i.test(notice)
                        ? "bg-[#fff5f5] text-[#e53238]"
                        : "bg-[#eef4ff] text-[#3665f3]"
                    }`}
                  >
                    {notice}
                  </p>
                ) : null}

                {variations.length ? (
                  <div className="mt-3 space-y-3">
                    {variations.map((variation) => {
                      const photoOptions = (variation.options || []).filter((opt) => opt.photo_url);
                      return (
                        <div key={variation.id}>
                          <p className="text-[12.5px] font-semibold text-[#0f1c3f]">{variation.name}</p>
                          {photoOptions.length ? (
                            <div className="mt-1.5 flex flex-wrap gap-2">
                              {(variation.options || []).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setPicked((current) => ({ ...current, [variation.name]: opt.value }))}
                                  className={`overflow-hidden rounded-xl border ${picked[variation.name] === opt.value ? "border-[#3665f3] ring-2 ring-[#3665f3]/30" : "border-[#e2e8f0]"}`}
                                  title={opt.value}
                                >
                                  {opt.photo_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={opt.photo_url} alt={opt.value} className="h-14 w-14 object-cover" />
                                  ) : (
                                    <span className="flex h-14 min-w-14 items-center justify-center px-2 text-[12px]">{opt.value}</span>
                                  )}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <select
                              className="mt-1 h-10 w-full rounded-full border border-[#e2e8f0] px-3 font-normal"
                              value={picked[variation.name] || ""}
                              onChange={(e) => setPicked((current) => ({ ...current, [variation.name]: e.target.value }))}
                            >
                              <option value="">Select {variation.name}</option>
                              {(variation.options || []).map((opt) => (
                                <option key={opt.id} value={opt.value}>{opt.value}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {live && (!isAuction || isFixed || biddingOpen) ? (
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[#0f1c3f]">Quantity</span>
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 items-center rounded-full border border-[#e2e8f0]">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={qty <= 1}
                        className="w-8 text-[16px] disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => setQty((n) => Math.max(1, n - 1))}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, maxBuy)}
                        aria-label="Quantity"
                        value={qty}
                        onChange={(e) => {
                          const next = Number(e.target.value) || 1;
                          setQty(Math.min(Math.max(1, next), Math.max(1, maxBuy)));
                        }}
                        className="w-10 border-0 bg-transparent text-center text-[13.5px] font-semibold outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={held || maxBuy < 1 || qty >= maxBuy}
                        className="w-8 text-[16px] disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => setQty((n) => Math.min(n + 1, maxBuy))}
                      >
                        +
                      </button>
                    </div>
                    <span className={`text-[12px] font-medium ${held ? "text-[#e53238]" : "text-[#16a34a]"}`}>
                      {held ? "Temporarily unavailable / reserved" : `Only ${stock} left in stock`}
                    </span>
                  </div>
                </div>
                ) : null}

                {live && !verifiedForSale ? (
                  <p className="mt-4 rounded-xl bg-[#fff8eb] px-4 py-3 text-[13.5px] leading-relaxed text-[#8a5a00]">
                    {isOwner
                      ? "This listing is waiting for admin verification. Buyers cannot purchase it until it is approved."
                      : listing.purchase_block || "This item is not verified for sale yet."}
                  </p>
                ) : null}

                {isOwner ? (
                  <>
                    <Link
                      href={`/sell/edit/${listing.id}`}
                      className="mt-4 flex h-11 w-full items-center justify-center rounded-full border border-[#d7e0ec] text-[14px] font-semibold text-[#0f1c3f]"
                    >
                      Edit listing
                    </Link>
                    <Link
                      href="/sell/listings"
                      className="mt-2 flex h-11 w-full items-center justify-center rounded-full border border-[#d7e0ec] text-[14px] font-semibold text-[#0f1c3f]"
                    >
                      Manage listings
                    </Link>
                  </>
                ) : null}

                {isAuction && biddingOpen && verifiedForSale && !isOwner ? (
                  <form
                    className={`${isOwner ? "mt-2" : "mt-4"}`}
                    onSubmit={(e) => {
                      e.preventDefault();
                      placeBid().catch((err) => setNotice(err instanceof Error ? err.message : "Bid failed"));
                    }}
                  >
                    <label className="text-[12.5px] font-medium text-[#5b6780]">
                      {youLead ? "Raise your bid (NPR)" : "Enter your bid (NPR)"}
                    </label>
                    <p className="mt-1 text-[12px] text-[#5b6780]">
                      {youLead
                        ? `You lead at ${money(price)}. Enter at least ${money(minNext)} to raise the current bid.`
                        : bidCount > 0
                          ? `Current bid ${money(price)}. Bid at least ${money(minNext)}.`
                          : `Starting bid ${money(Math.max(Number(listing.auction_start_price || 0), minNext))}. Enter that amount or more.`}
                    </p>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        ref={bidInputRef}
                        value={maxBid}
                        onChange={(e) => setMaxBid(e.target.value)}
                        inputMode="decimal"
                        placeholder={String(minNext)}
                        className="h-10 flex-1 rounded-full border border-[#e2e8f0] px-4 text-[14px]"
                        disabled={!live || bidBusy}
                      />
                      <button type="submit" className="h-10 rounded-full bg-[#3665f3] px-4 text-[13px] font-semibold text-white disabled:opacity-60" disabled={!live || bidBusy}>
                        {bidBusy ? "…" : "Place Bid"}
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {[50, 100, 500, 1000].map((add) => (
                        <button
                          key={add}
                          type="button"
                          disabled={!live || bidBusy}
                          className="h-9 rounded-full border border-[#d7e0ec] text-[12.5px] font-semibold text-[#0f1c3f] hover:border-[#3665f3] hover:text-[#3665f3] disabled:opacity-60"
                          onClick={() => {
                            const amount = Math.max(minNext, price + add);
                            placeBid(amount).catch((err) => setNotice(err instanceof Error ? err.message : "Bid failed"));
                          }}
                        >
                          +{add}
                        </button>
                      ))}
                    </div>
                    {youLead ? <p className="mt-2 text-[12.5px] font-semibold text-[#12a37e]">You are the high bidder.</p> : null}
                    {canRetract ? (
                      <button
                        type="button"
                        className="mt-2 text-[12.5px] font-semibold text-[#e53238]"
                        disabled={bidBusy}
                        onClick={() => retractBid().catch((err) => setNotice(err instanceof Error ? err.message : "Could not retract"))}
                      >
                        Retract this bid (within 1 hour)
                      </button>
                    ) : null}
                    <p className="mt-2 text-[11.5px] leading-snug text-[#8a94a6]">
                      By placing a bid, you agree to MeroAuction&apos;s Terms of Service and Privacy Policy.
                    </p>
                    <ul className="mt-3 space-y-1 text-[12px] text-[#5b6780]">
                      {bids.slice(0, 6).map((b, i) => (
                        <li key={`${b.created_at}-${i}`}>{money(b.amount)} · {b.bidder}</li>
                      ))}
                    </ul>
                    {bids.length > 6 ? (
                      <button type="button" className="mt-2 text-[12.5px] font-semibold text-[#3665f3]" onClick={() => setTab("overview")}>
                        See all {bidCount} bids
                      </button>
                    ) : null}
                  </form>
                ) : null}

                {isFixed && live && verifiedForSale ? (
                  <button
                    type="button"
                    disabled={(variations.length > 0 && !selectedSku) || stock < 1 || held}
                    className={`${isOwner || isAuction ? "mt-2" : "mt-4"} inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#3665f3] text-[14.5px] font-semibold text-white hover:bg-[#2953c6] disabled:opacity-60`}
                    onClick={() => buyNow().catch((err) => setNotice(err instanceof Error ? err.message : "Could not add to cart"))}
                  >
                    <Icon name="cart" />
                    {held
                      ? "Temporarily unavailable / reserved"
                      : stock < 1
                      ? "Out of stock"
                      : variations.length && !selectedSku
                        ? "Select options"
                        : isAuction
                          ? `Buy It Now · ${money(Number(listing.price || 0))}`
                          : "Buy It Now"}
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={watchBusy}
                  onClick={() => saveWatch().catch((err) => setNotice(err instanceof Error ? err.message : "Could not update watchlist"))}
                  className={`mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border text-[14px] font-semibold disabled:opacity-60 ${
                    saved ? "border-[#e53238] bg-[#fff5f5] text-[#e53238]" : "border-[#d7e0ec] text-[#0f1c3f]"
                  }`}
                >
                  <WatchlistIcon saved={saved} size={16} />
                  {watchBusy ? "Saving…" : saved ? "Saved to watchlist" : "Add to watchlist"}
                </button>
                <SaveToCollection listingId={listing.id} />

                {isOwner && isAuction ? (
                  <ul className="mt-4 space-y-1 text-[12px] text-[#5b6780]">
                    {bids.length ? bids.slice(0, 6).map((b, i) => (
                      <li key={`${b.created_at}-${i}`}>{money(b.amount)} · {b.bidder}</li>
                    )) : <li>No bids yet.</li>}
                  </ul>
                ) : null}

                {listing.allow_best_offer && live && verifiedForSale ? (
                  <form
                    className="mt-3 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendOffer().catch((err) => setNotice(err instanceof Error ? err.message : "Offer failed"));
                    }}
                  >
                    <input value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Best offer" className="h-11 flex-1 rounded-full border border-[#e2e8f0] px-4 text-[14px]" />
                    <button className="h-11 rounded-full border border-[#3665f3] px-5 text-[13.5px] font-semibold text-[#3665f3]">Make offer</button>
                  </form>
                ) : null}
              </div>

              <form
                className="rounded-2xl border border-[#e7eef6] bg-white p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  contactSeller().catch((err) => setNotice(err instanceof Error ? err.message : "Could not message seller"));
                }}
              >
                <p className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0f1c3f]">
                  <span className="text-[#3665f3]"><Icon name="chat" /></span>
                  {isOwner ? "Buyer messages" : "Private message"}
                </p>
                {isOwner ? (
                  <Link href="/account?tab=messages" className="mt-2 inline-block text-[13px] font-semibold text-[#3665f3]">
                    Open inbox
                  </Link>
                ) : (
                  <>
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Send a private message. Public questions go in Q&A."
                      className="mt-2 min-h-16 w-full rounded-xl border border-[#e2e8f0] px-3 py-2 text-[13px]"
                    />
                    <button type="submit" disabled={messageBusy} className="mt-2 text-[13px] font-semibold text-[#3665f3] disabled:opacity-60">
                      {messageBusy ? "Sending…" : "Message seller"}
                    </button>
                  </>
                )}
              </form>
            </aside>
          </div>
        </div>
        {similar.length ? (
          <section className="page-shell pb-10">
            <h2 className="mb-3 text-[18px] font-bold text-[#0f1c3f]">Similar items</h2>
            <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {similar.slice(0, 4).map((item) => (
                <Link key={item.id} href={`/listing/${item.id}`} className="group overflow-hidden rounded-xl border border-[#e7eef6] bg-white hover:shadow-sm">
                  {item.primary_photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <span className="listing-photo-frame relative block">
                      <img src={item.primary_photo} alt="" className="aspect-square w-full object-contain" />
                    </span>
                  ) : (
                    <span className="flex aspect-square items-center justify-center bg-[#f4f8fd] text-[11px] text-[#8a94a6]">No image</span>
                  )}
                  <span className="block p-2">
                    <span className="line-clamp-2 text-[12px] text-[#0f1c3f]">{item.title}</span>
                    <span className="mt-1 block text-[13px] font-bold">{money(Number(item.auction_current_price || item.price || 0))}</span>
                  </span>
                </Link>
              ))}
              <SimilarItemsAd className="col-span-2 sm:col-span-4 lg:col-span-2" />
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
