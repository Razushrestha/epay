export type NoticeIcon =
  | "bell"
  | "gavel"
  | "cart"
  | "package"
  | "check"
  | "message"
  | "shield"
  | "wallet"
  | "alert"
  | "star"
  | "tag"
  | "id";

export type NoticeStyle = {
  icon: NoticeIcon;
  bg: string;
  fg: string;
  defaultTitle: string;
  defaultDescription: string;
};

const DEFAULT_STYLE: NoticeStyle = {
  icon: "bell",
  bg: "#eef3ff",
  fg: "#3665f3",
  defaultTitle: "MeroAuction update",
  defaultDescription: "Open your account to see the latest details.",
};

const STYLES: Record<string, NoticeStyle> = {
  bid: { icon: "gavel", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "New bid", defaultDescription: "Someone placed a bid on your listing." },
  outbid: { icon: "gavel", bg: "#fff5f5", fg: "#e53238", defaultTitle: "You were outbid", defaultDescription: "Place a higher maximum bid to take the lead." },
  won: { icon: "star", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "You won the auction", defaultDescription: "Pay within 48 hours to complete your purchase." },
  sold: { icon: "check", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Item sold", defaultDescription: "A buyer completed this sale." },
  lost: { icon: "gavel", bg: "#f3f4f6", fg: "#6b7280", defaultTitle: "Auction ended", defaultDescription: "You did not win this auction." },
  offer: { icon: "tag", bg: "#fff8eb", fg: "#b45309", defaultTitle: "New offer", defaultDescription: "A buyer sent a Best Offer on your listing." },
  offer_accepted: { icon: "check", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Offer accepted", defaultDescription: "Complete payment to finish this purchase." },
  offer_declined: { icon: "alert", bg: "#fff5f5", fg: "#e53238", defaultTitle: "Offer declined", defaultDescription: "This Best Offer was not accepted." },
  offer_counter: { icon: "tag", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Counter offer", defaultDescription: "Review the new price and respond." },
  offer_expired: { icon: "tag", bg: "#f3f4f6", fg: "#6b7280", defaultTitle: "Offer expired", defaultDescription: "The offer expired before a response." },
  message: { icon: "message", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "New message", defaultDescription: "You have a new message on MeroAuction." },
  question: { icon: "message", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "Listing question", defaultDescription: "There is a new question on your listing." },
  shipped: { icon: "package", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "Order shipped", defaultDescription: "Tracking details are in your orders." },
  delivered: { icon: "package", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Order delivered", defaultDescription: "Confirm you received the item when you are ready." },
  completed: { icon: "check", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Order completed", defaultDescription: "Leave feedback for this order." },
  order_paid: { icon: "cart", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Payment confirmed", defaultDescription: "Funds are held in escrow until delivery." },
  listing_approved: { icon: "check", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Listing verified", defaultDescription: "Buyers can purchase this item now." },
  kyc_approved: { icon: "id", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Seller account verified", defaultDescription: "You can start listing items on MeroAuction." },
  payout_available: { icon: "wallet", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Funds released", defaultDescription: "Money is available in your seller wallet." },
  payout_paid: { icon: "wallet", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Payout sent", defaultDescription: "Your payout was sent to your bank details." },
  refund: { icon: "wallet", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Refund processed", defaultDescription: "The refund is on its way to the original payment method." },
  return: { icon: "package", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Return update", defaultDescription: "There is an update on a return." },
  case: { icon: "shield", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Case update", defaultDescription: "Open Resolution Center to review this case." },
  ticket: { icon: "message", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "New support ticket", defaultDescription: "A buyer or seller opened a support request." },
  strike: { icon: "alert", bg: "#fff5f5", fg: "#e53238", defaultTitle: "Account warning", defaultDescription: "Review your account standing for details." },
  unpaid: { icon: "alert", bg: "#fff5f5", fg: "#e53238", defaultTitle: "Unpaid order", defaultDescription: "An unpaid auction win needs attention." },
  ending_soon: { icon: "gavel", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Auction ending soon", defaultDescription: "This auction ends within an hour." },
  reserve_met: { icon: "gavel", bg: "#e8f8ef", fg: "#15803d", defaultTitle: "Reserve met", defaultDescription: "This auction has met the reserve price." },
  auction_ended: { icon: "gavel", bg: "#f3f4f6", fg: "#6b7280", defaultTitle: "Auction ended", defaultDescription: "This auction has ended." },
  relist: { icon: "tag", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "Listing relisted", defaultDescription: "Your item was listed again." },
  second_chance: { icon: "star", bg: "#fff8eb", fg: "#b45309", defaultTitle: "Second-chance offer", defaultDescription: "You can still buy this item." },
  saved_search: { icon: "bell", bg: "#eef3ff", fg: "#3665f3", defaultTitle: "New saved-search matches", defaultDescription: "New items match a search you saved." },
};

export function notificationStyle(type: string | null | undefined): NoticeStyle {
  return STYLES[String(type || "")] || DEFAULT_STYLE;
}

export function presentNotification(input: {
  type?: string | null;
  title?: string | null;
  body?: string | null;
}) {
  const style = notificationStyle(input.type);
  const title = String(input.title || "").trim() || style.defaultTitle;
  const description = String(input.body || "").trim() || style.defaultDescription;
  return { ...style, title, description };
}
