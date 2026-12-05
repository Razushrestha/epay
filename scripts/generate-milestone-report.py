"""Generate Nexlo Milestone 1–4 status report as a Word document."""
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = Path(__file__).resolve().parents[1] / "Nexlo_Milestone_Status_Report_M1-M4.docx"


def set_cell_shading(cell, hex_color: str) -> None:
    from docx.oxml import OxmlElement

    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)


def style_doc(doc: Document) -> None:
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)
    style._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    for i in range(1, 4):
        h = doc.styles[f"Heading {i}"]
        h.font.color.rgb = RGBColor(0x0F, 0x1C, 0x3F)
        h.font.name = "Calibri"


def add_para(doc, text, *, bold=False, size=11, color=None, space_after=6, align=None):
    p = doc.add_paragraph()
    if align:
        p.alignment = align
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color
    p.paragraph_format.space_after = Pt(space_after)
    return p


def add_table(doc, headers, rows, col_widths=None):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = h
        for p in hdr[i].paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.size = Pt(10)
                r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        set_cell_shading(hdr[i], "0F1C3F")
    for ri, row in enumerate(rows):
        cells = table.rows[ri + 1].cells
        for ci, val in enumerate(row):
            cells[ci].text = str(val)
            for p in cells[ci].paragraphs:
                for r in p.runs:
                    r.font.size = Pt(9)
            # light stripe
            if ri % 2 == 1:
                set_cell_shading(cells[ci], "F4F8FD")
    if col_widths:
        for row in table.rows:
            for i, w in enumerate(col_widths):
                row.cells[i].width = Inches(w)
    doc.add_paragraph()
    return table


def main():
    doc = Document()
    style_doc(doc)
    section = doc.sections[0]
    section.top_margin = Inches(0.75)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(0.85)
    section.right_margin = Inches(0.85)

    # Cover
    add_para(
        doc,
        "NEXLO AUCTION PLATFORM",
        bold=True,
        size=22,
        color=RGBColor(0x0F, 0x1C, 0x3F),
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=4,
    )
    add_para(
        doc,
        "Milestone Status Report — Phases 1, 2, 3 & 4",
        bold=True,
        size=16,
        color=RGBColor(0x36, 0x65, 0xF3),
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=12,
    )
    add_para(
        doc,
        "Prepared against: Software Development Agreement — Nepatronix Technology Pvt. Ltd. & Sameer Shrestha",
        size=10,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=2,
    )
    add_para(
        doc,
        "Agreement Effective Date: 02 October 2026  |  Report Date: 07 November 2026  |  Project week ~5 of 16",
        size=10,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=2,
    )
    add_para(
        doc,
        "Total Project Fee: NPR 13,00,000 (+ VAT 13%)  |  Duration: 4 months (Annexure B & C)",
        size=10,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=18,
    )

    doc.add_heading("1. Executive Summary", level=1)
    bullets = [
        "At approximately Week 5 of the 16-week contract, product development is ahead of the monthly calendar: Milestone 1–3 feature work is largely implemented in code, and a substantial portion of Milestone 4 (returns, seller tools, admin) is already built.",
        "Overall implementation readiness (code): Milestone 1 ~92%, Milestone 2 ~90%, Milestone 3 ~88%, Milestone 4 ~72%.",
        "Formal Client acceptance (Annexure C demonstrations + 5 working-day review) has not yet been recorded against the phase checklists; feature readiness is not the same as invoice milestone acceptance.",
        "The primary blockers to production go-live are Client responsibilities under Clause 6 and Annexure D — not missing auction, cart, or admin application code.",
        "Client has not provided credentials / accounts for: production hosting & domain/SSL, live (and confirmed sandbox) payment gateways, email (Mailgun), SMS/OTP (Sparrow or equivalent), and OAuth apps for Google, Facebook and Apple ID.",
        "Until email/SMS credentials are supplied, the platform intentionally uses a QA static OTP (123456) and skips transactional email/SMS delivery so development and testing can continue.",
        "Social login (Google / Facebook / Apple) is integrated in code but runs in demo mode without Client OAuth app credentials.",
        "eSewa and Khalti payment flows are integrated; staging uses default/sandbox-style keys. Live merchant credentials are still required for go-live (contract target ~Week 13).",
        "Software escrow, double-entry ledger, refunds and payouts are implemented; Nepal Rastra Bank / regulatory confirmation for holding customer funds remains a Client obligation (~Week 13).",
        "Milestone 4 open items: formal security review sign-off, production performance tuning on Client infra, Client UAT users, go-live cutover, staff training (≤4 hours), and handover documentation pack.",
    ]
    for b in bullets:
        doc.add_paragraph(b, style="List Bullet")

    doc.add_heading("2. Contract Snapshot", level=1)
    add_table(
        doc,
        ["Item", "Detail"],
        [
            ["Developer", "Nepatronix Technology Pvt. Ltd., Kupondole, Lalitpur"],
            ["Client", "Sameer Shrestha, Kathmandu"],
            ["Platform", "Web-based auction & marketplace (eBay-style) + admin back-office"],
            ["Excluded", "Native iOS/Android apps; Annexure A “Phase 2” features"],
            ["Timeline", "4 months / 16 weeks from 02 Oct 2026 (subject to Client Clause 6 delays)"],
            ["Payment", "10% advance + M1 20% + M2 20% + M3 25% + M4 25% (Annexure B)"],
            ["Third-party costs", "Servers, domain, SSL, gateways, SMS, email — borne by Client (Clause 4.6)"],
        ],
        col_widths=[1.6, 5.2],
    )

    # -------- Milestone 1 --------
    doc.add_heading("3. Milestone 1 — Month 1 (Annexure C)", level=1)
    add_para(
        doc,
        "Contract deliverables: Requirements sign-off, UI/UX design, system and database architecture, environment and pipeline setup, user accounts, KYC and category catalog.",
        size=10,
        space_after=8,
    )
    add_para(doc, "Overall status: MOSTLY COMPLETE  |  Estimated implementation: ~92%", bold=True, color=RGBColor(0x12, 0xA3, 0x7E))
    add_para(doc, "Linked payment (on acceptance): NPR 2,60,000 + VAT 13% = NPR 2,93,800", size=10)
    add_table(
        doc,
        ["Deliverable", "Status", "Evidence / notes"],
        [
            ["Requirements sign-off", "Partial", "Scope docs exist under phases/ and docs/; workshop acceptance boxes still open — Client written acceptance pending"],
            ["UI/UX design", "Done", "Storefront + admin shell shipped (src/app/**, design phase docs marked done)"],
            ["System & DB architecture", "Done", "docs/06–12 architecture/security; database migrations 001–003, 009"],
            ["Environment & pipeline", "Partial", "Docker Compose (Postgres/Redis/OpenSearch), GitHub CI (lint+build); full test suite not yet in CI"],
            ["User accounts", "Done", "Registration, login, sessions, 2FA/TOTP, passkeys, address book (server/identity.mjs, account pages)"],
            ["KYC", "Done", "Seller KYC upload, admin approve/reject, access logging (admin/kyc, identity APIs)"],
            ["Category catalog", "Done", "Category tree, item specifics, brands, conditions, fees, restrictions (catalog.mjs + admin catalog)"],
        ],
        col_widths=[1.8, 1.0, 4.0],
    )
    add_para(
        doc,
        "M1 blockers / Client dependency: Live email & SMS OTP cannot leave QA static mode until Mailgun + SMS credentials are provided. Formal M1 demonstration acceptance still required for invoice trigger.",
        size=10,
    )

    # -------- Milestone 2 --------
    doc.add_heading("4. Milestone 2 — Month 2 (Annexure C)", level=1)
    add_para(
        doc,
        "Contract deliverables: Listings (fixed price, photos, drafts, bulk upload), search and filters, cart and checkout, payment gateway integration on staging.",
        size=10,
        space_after=8,
    )
    add_para(doc, "Overall status: MOSTLY COMPLETE  |  Estimated implementation: ~90%", bold=True, color=RGBColor(0x12, 0xA3, 0x7E))
    add_para(doc, "Linked payment (on acceptance): NPR 2,60,000 + VAT 13% = NPR 2,93,800", size=10)
    add_table(
        doc,
        ["Deliverable", "Status", "Evidence / notes"],
        [
            ["Fixed-price listings", "Done", "Create/edit/publish; formats fixed / auction / both (listings.mjs, sell UI)"],
            ["Photos", "Done", "Upload pipeline with resize/thumbnails; local + S3-compatible path (upload.mjs)"],
            ["Drafts", "Done", "Draft → publish workflow in seller tools"],
            ["Bulk upload", "Done", "CSV/batch listing create with row-level errors (SellerHub)"],
            ["Search & filters", "Partial", "Postgres full-text search + facets live; OpenSearch used only if Client provides OPENSEARCH_URL"],
            ["Cart & checkout", "Done", "Multi-seller cart, stock reservation, coupons, VAT & shipping (cart.mjs, checkout page)"],
            ["Payment gateway (staging)", "Partial / Blocked on Client", "eSewa + Khalti integrated in payments.mjs; sandbox/default keys in .env.example — Client merchant sandbox/live accounts not confirmed"],
        ],
        col_widths=[1.8, 1.2, 3.8],
    )

    # -------- Milestone 3 --------
    doc.add_heading("5. Milestone 3 — Month 3 (Annexure C)", level=1)
    add_para(
        doc,
        "Contract deliverables: Auctions with proxy bidding and live updates, Best Offer, orders and shipping, ledger, escrow and payouts, messaging, notifications and feedback.",
        size=10,
        space_after=8,
    )
    add_para(doc, "Overall status: MOSTLY COMPLETE (feature-ahead of calendar)  |  Estimated implementation: ~88%", bold=True, color=RGBColor(0x12, 0xA3, 0x7E))
    add_para(doc, "Linked payment (on acceptance): NPR 3,25,000 + VAT 13% = NPR 3,67,250", size=10)
    add_table(
        doc,
        ["Deliverable", "Status", "Evidence / notes"],
        [
            ["Proxy bidding / auctions", "Done", "Max bid, increments, soft close, unpaid item & second-chance (auctions.mjs)"],
            ["Live updates", "Done", "SSE auction stream + LiveListing EventSource; optional Redis pub/sub"],
            ["Best Offer", "Done", "Offer / accept / decline / counter + auto rules (offers.mjs)"],
            ["Orders & shipping", "Done", "Order lifecycle, tracking, auto-complete, invoice (fulfillment.mjs, orders UI)"],
            ["Ledger", "Done", "Double-entry journals & integrity helpers (ledger.mjs)"],
            ["Escrow & payouts", "Done (software) / Client regulatory", "Escrow hold/release, seller wallet, payouts, refunds; NRB confirmation = Client"],
            ["Messaging", "Done", "Buyer–seller inbox, spam filter, vacation auto-reply (inbox.mjs)"],
            ["Notifications", "Partial / Blocked on Client", "In-app notifications Done; email/SMS templates skip when Mailgun/Sparrow credentials absent"],
            ["Feedback & DSR", "Done", "Buyer/seller feedback and detailed seller ratings"],
        ],
        col_widths=[1.8, 1.3, 3.7],
    )

    # -------- Milestone 4 --------
    doc.add_heading("6. Milestone 4 — Month 4 (Annexure C)", level=1)
    add_para(
        doc,
        "Contract deliverables: Returns and disputes, seller dashboard and admin panel, testing, security review, performance tuning, UAT, go-live, training and handover.",
        size=10,
        space_after=8,
    )
    add_para(doc, "Overall status: IN PROGRESS  |  Estimated implementation: ~72%", bold=True, color=RGBColor(0xB4, 0x53, 0x09))
    add_para(doc, "Linked payment (on acceptance / go-live): NPR 3,25,000 + VAT 13% = NPR 3,67,250", size=10)
    add_table(
        doc,
        ["Deliverable", "Status", "Evidence / notes"],
        [
            ["Returns & disputes", "Done", "Return requests, case management, evidence, admin decisions (returns.mjs, resolution + admin disputes)"],
            ["Seller dashboard", "Done", "GMV, inventory tools, vacation mode, reports (seller-tools.mjs, SellerHub)"],
            ["Admin back-office", "Done", "RBAC admin desks (users, KYC, listings, orders, finance, disputes, CMS, audit, etc.); ADMIN_PHASES 77/77 verify"],
            ["Testing", "Partial", "Unit/smoke/load/UAT scripts exist; CI currently lint+build; full Client UAT not executed"],
            ["Security review", "Partial", "Rate limits, password policy, webhook signatures, security docs — formal signed review pending"],
            ["Performance tuning", "Partial", "Indexes + load-test script; production CDN/OpenSearch/replicas depend on Client infra"],
            ["UAT", "Partial / Blocked on Client", "Admin UAT page + scripts ready; Client test users (Week 15) not provided"],
            ["Go-live", "Blocked", "Requires domain, SSL, production hosts, live gateways, real OTP channels"],
            ["Training & handover", "Missing", "≤4 hour staff training + manuals/handover pack not yet delivered"],
        ],
        col_widths=[1.8, 1.3, 3.7],
    )

    # -------- Client credentials --------
    doc.add_heading("7. Client-Provided Infrastructure & Credentials (Clause 6 / Annexure D)", level=1)
    add_para(
        doc,
        "Per Clause 4.6 and Clause 6, the following are Client-borne costs and Client-supplied credentials. As of this report, the Client has not provided the production / live credentials required to leave QA/demo mode and complete go-live.",
        space_after=8,
    )
    add_table(
        doc,
        ["Item", "Contract timing", "Code status", "Credential status", "Impact"],
        [
            [
                "Hosting / servers (app, API, worker, DB, Redis)",
                "Staging ~Week 2; Prod ~Week 12",
                "App runs locally; deploy guides exist (e.g. Neon / Render / Vercel path)",
                "NOT PROVIDED — Client production stack not confirmed",
                "Cannot declare contractual go-live on Client infrastructure",
            ],
            [
                "Domain name + SSL certificate",
                "~Week 12",
                "Application is domain-agnostic (config via FRONTEND_URL / CORS)",
                "NOT PROVIDED",
                "Blocks public HTTPS launch and OAuth callback URLs",
            ],
            [
                "Payment gateways (eSewa + Khalti) — sandbox",
                "~Week 4",
                "Integrated (initiate, verify, webhooks) in server/payments.mjs",
                "Client merchant sandbox ownership NOT CONFIRMED (defaults in .env.example only)",
                "Staging payment demo incomplete without Client merchant accounts",
            ],
            [
                "Payment gateways — live credentials",
                "~Week 13",
                "Production URL switch documented",
                "NOT PROVIDED",
                "Live checkout blocked",
            ],
            [
                "Email service (Mailgun)",
                "~Week 4",
                "server/mail.mjs integrated",
                "NOT PROVIDED (MAILGUN_API_KEY / MAILGUN_DOMAIN empty)",
                "Transactional email & email OTP cannot be delivered; QA uses static OTP 123456",
            ],
            [
                "SMS / OTP (Sparrow or webhook)",
                "~Week 4",
                "server/sms.mjs integrated",
                "NOT PROVIDED (SPARROW_TOKEN / SMS_WEBHOOK_URL empty)",
                "Phone OTP and SMS alerts blocked",
            ],
            [
                "Login with Google",
                "With identity / M1",
                "POST /api/v1/auth/google + SocialSignIn UI",
                "NOT PROVIDED (GOOGLE_CLIENT_ID / NEXT_PUBLIC_GOOGLE_CLIENT_ID)",
                "Runs in DEMO mode only",
            ],
            [
                "Login with Facebook",
                "With identity / M1",
                "POST /api/v1/auth/facebook + token verify",
                "NOT PROVIDED (FACEBOOK_APP_ID / FACEBOOK_APP_SECRET)",
                "Runs in DEMO mode only",
            ],
            [
                "Login with Apple ID",
                "With identity / M1",
                "POST /api/v1/auth/apple + identity token verify",
                "NOT PROVIDED (APPLE_CLIENT_ID / NEXT_PUBLIC_APPLE_CLIENT_ID)",
                "Runs in DEMO mode only",
            ],
            [
                "Object storage / CDN",
                "With hosting",
                "Local uploads + S3-compatible + optional CDN_URL",
                "Production bucket/CDN NOT CONFIRMED",
                "Images work in dev; production media/CDN TBD",
            ],
            [
                "OpenSearch (optional scale)",
                "Search package",
                "Optional index when OPENSEARCH_URL set; else Postgres FTS",
                "NOT PROVIDED",
                "Acceptable for MVP; proposal-scale search incomplete",
            ],
            [
                "Escrow regulatory / NRB confirmation",
                "~Week 13",
                "Software escrow & payouts implemented",
                "Client confirmation UNKNOWN",
                "Legal/compliance risk on live money flows",
            ],
            [
                "UAT test users & cooperation",
                "~Week 15",
                "UAT scripts + admin UAT page ready",
                "NOT PROVIDED",
                "Blocks formal Milestone 4 acceptance",
            ],
        ],
        col_widths=[1.4, 1.1, 1.5, 1.5, 1.3],
    )

    doc.add_heading("7.1 Credentials checklist for the Client", level=2)
    add_para(doc, "Please supply the following as soon as possible (ideally immediately for staging; live keys by Week 13):", space_after=6)
    checklist = [
        "Hosting: preferred provider + SSH/API access or invite Developer team; staging URL.",
        "Domain: registered domain name + DNS access; SSL certificate or ACME/Let’s Encrypt approval.",
        "eSewa: Merchant code, sandbox + live URLs confirmation, success/failure callback allow-list.",
        "Khalti: Public key, secret key (sandbox then live), webhook secret if applicable.",
        "Mailgun: API key, sending domain (verified), from-address.",
        "SMS: Sparrow token and/or SMS webhook URL + sender ID.",
        "Google Cloud OAuth: Web client ID (and secret if used) with authorised origins/redirect URIs.",
        "Facebook Developer app: App ID + App Secret; Valid OAuth redirect URIs.",
        "Apple Developer: Services ID (client ID), Team ID, Key ID, private key (.p8), redirect URI.",
        "Object storage: S3-compatible access key, secret, bucket, region; optional CDN base URL.",
        "Written confirmation on escrow / NRB approach for holding buyer funds.",
        "Brand assets, final policies (T&Cs, privacy, fees/commission) if not already fully supplied (Week 4).",
    ]
    for c in checklist:
        doc.add_paragraph(c, style="List Number")

    doc.add_heading("8. Current QA Workarounds (until credentials arrive)", level=1)
    add_table(
        doc,
        ["Area", "Temporary behaviour", "Production requirement"],
        [
            ["Email / SMS OTP", "Static OTP 123456; Mailgun/SMS dispatch skipped", "Disable static OTP; configure Mailgun + Sparrow"],
            ["Storefront 2FA", "Password-only path for non-staff QA accounts", "Re-enable OTP/2FA policy per security design"],
            ["Social login", "Demo email prompt when OAuth apps unset", "Set ALLOW_DEMO_SOCIAL=0 and live provider IDs"],
            ["Payments", "Sandbox/default keys in environment template", "Client merchant sandbox then live keys"],
            ["Search", "Postgres full-text search", "Optional OpenSearch cluster for scale"],
        ],
        col_widths=[1.4, 2.8, 2.6],
    )

    doc.add_heading("9. Payment Schedule Status (Annexure B)", level=1)
    add_table(
        doc,
        ["#", "Trigger", "Share", "Amount + VAT", "Implementation readiness", "Acceptance status"],
        [
            ["1", "Advance on signing", "10%", "NPR 1,46,900", "N/A", "Per contract / Client records"],
            ["2", "Milestone 1 accepted", "20%", "NPR 2,93,800", "~92% built", "Pending Client demo acceptance"],
            ["3", "Milestone 2 accepted", "20%", "NPR 2,93,800", "~90% built", "Pending Client demo acceptance"],
            ["4", "Milestone 3 accepted", "25%", "NPR 3,67,250", "~88% built", "Pending (calendar Month 3)"],
            ["5", "Milestone 4 go-live", "25%", "NPR 3,67,250", "~72% built; go-live blocked on Client infra", "Not started formally"],
        ],
        col_widths=[0.4, 1.5, 0.7, 1.2, 1.6, 1.4],
    )
    add_para(
        doc,
        "Note: Under Clause 3.4, delays caused by Client failure to perform Clause 6 responsibilities extend the Project timeline and do not constitute Developer breach.",
        size=10,
    )

    doc.add_heading("10. Recommended Next Actions", level=1)
    doc.add_heading("10.1 Client", level=2)
    for a in [
        "Provide Mailgun and SMS credentials immediately so OTP and notifications can leave QA static mode.",
        "Create and share Google, Facebook and Apple OAuth applications (with correct redirect URIs for staging/production domains).",
        "Confirm eSewa and Khalti merchant sandbox accounts for a joint staging payment demonstration; schedule live keys for Week 13.",
        "Confirm production hosting approach, domain, SSL, Redis, storage/CDN, and whether OpenSearch is required at launch.",
        "Confirm NRB / escrow regulatory position in writing.",
        "Attend Milestone 1 (and Milestone 2) staging demonstrations; accept or raise written defects within five (5) working days (Clause 3.3).",
        "Nominate UAT users ahead of Week 15.",
    ]:
        doc.add_paragraph(a, style="List Number")

    doc.add_heading("10.2 Developer (Nepatronix)", level=2)
    for a in [
        "Schedule combined Milestone 1 + 2 staging demonstration with acceptance script.",
        "Maintain clear “configured vs demo/static” status on staging (UAT checklist).",
        "Expand CI to run automated server tests and smoke checks.",
        "Prepare admin / seller / buyer handover guides and ≤4-hour training agenda for Milestone 4.",
        "Upon receipt of credentials: switch off static OTP and demo social on shared staging; run end-to-end payment and OTP smoke tests.",
        "Complete formal security review checklist and performance pass once Client production-like hosts are available.",
    ]:
        doc.add_paragraph(a, style="List Number")

    doc.add_heading("11. Conclusion", level=1)
    add_para(
        doc,
        "Development of the Nexlo auction marketplace is substantially advanced relative to the contractual calendar. Milestones 1–3 core product surfaces are largely implemented, and Milestone 4 product modules (returns, seller tools, admin RBAC) are largely in place. "
        "However, go-live and several acceptance-critical integrations remain blocked because the Client has not yet provided hosting/domain, payment merchant credentials, email, SMS/OTP, or Google/Facebook/Apple login credentials as required under Clause 6 and Annexure D. "
        "Once those credentials and infrastructure are supplied, the Developer can complete production hardening, UAT, training and handover under Milestone 4.",
        space_after=12,
    )

    add_para(doc, "— End of Report —", bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=6)
    add_para(
        doc,
        f"Generated for internal / Client communication · {date.today().isoformat()} · Based on Software Development Agreement Annexures A–D and current codebase review.",
        size=9,
        color=RGBColor(0x6B, 0x75, 0x87),
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )

    doc.save(OUT)
    print(str(OUT))


if __name__ == "__main__":
    main()
