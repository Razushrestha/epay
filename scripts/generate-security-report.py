"""Build the MeroAuction audit and security report (.docx). Converted to .doc with Word afterwards."""
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "MeroAuction_Audit_and_Security_Report.docx"

NAVY = RGBColor(0x0F, 0x1C, 0x3F)
GREY = RGBColor(0x5B, 0x67, 0x80)
SEVERITY_FILL = {"Critical": "C0392B", "High": "E67E22", "Medium": "F4D03F", "Low": "5DADE2", "Info": "AAB7B8"}
SEVERITY_TEXT = {"Critical": "FFFFFF", "High": "FFFFFF", "Medium": "000000", "Low": "000000", "Info": "000000"}
STATUS_FILL = {"Fixed": "27AE60", "Open": "C0392B", "Mitigated": "E67E22", "Info": "AAB7B8"}
STATUS_TEXT = {"Fixed": "FFFFFF", "Open": "FFFFFF", "Mitigated": "FFFFFF", "Info": "000000"}

doc = Document()

# ---------- page + base styles ----------
section = doc.sections[0]
section.page_width, section.page_height = Cm(21.0), Cm(29.7)
section.left_margin = section.right_margin = Cm(2.0)
section.top_margin, section.bottom_margin = Cm(2.0), Cm(2.0)

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10.5)
normal.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
normal.paragraph_format.space_after = Pt(6)
normal.paragraph_format.line_spacing = 1.1

for name, size, color in (("Heading 1", 18, NAVY), ("Heading 2", 14, NAVY), ("Heading 3", 11.5, GREY)):
    style = doc.styles[name]
    style.font.name = "Calibri"
    style.font.size = Pt(size)
    style.font.bold = True
    style.font.color.rgb = color
    style.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    style.paragraph_format.space_before = Pt(14 if name == "Heading 1" else 10)
    style.paragraph_format.space_after = Pt(6)
    style.paragraph_format.keep_with_next = True


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell(cell, text, *, bold=False, color=None, size=9.5, align=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.space_before = Pt(2)
    if align:
        p.alignment = align
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def set_widths(table, widths_cm):
    table.autofit = False
    for idx, width in enumerate(widths_cm):
        table.columns[idx].width = Cm(width)
    for row in table.rows:
        for idx, width in enumerate(widths_cm):
            row.cells[idx].width = Cm(width)


def repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader")
    el.set(qn("w:val"), "true")
    tr_pr.append(el)


def no_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:cantSplit")
    el.set(qn("w:val"), "true")
    tr_pr.append(el)


def table(headers, rows, widths, *, badge_cols=None, header_fill="0F1C3F"):
    """badge_cols: {col_index: (fill_map, text_map)} to colour cells by their text."""
    badge_cols = badge_cols or {}
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        set_cell(t.rows[0].cells[i], h, bold=True, color="FFFFFF")
        shade(t.rows[0].cells[i], header_fill)
    repeat_header(t.rows[0])
    for r_idx, row in enumerate(rows):
        cells = t.add_row().cells
        no_split(t.rows[-1])
        for i, value in enumerate(row):
            if i in badge_cols:
                fills, texts = badge_cols[i]
                key = value.split(" ")[0]
                set_cell(cells[i], value, bold=True, color=texts.get(key, "000000"), align=WD_ALIGN_PARAGRAPH.CENTER)
                shade(cells[i], fills.get(key, "FFFFFF"))
            else:
                set_cell(cells[i], value)
                if r_idx % 2 == 1:
                    shade(cells[i], "F4F6FA")
    set_widths(t, widths)
    doc.add_paragraph()
    return t


def h1(text):
    doc.add_heading(text, level=1)


def h2(text):
    doc.add_heading(text, level=2)


def h3(text):
    doc.add_heading(text, level=3)


def para(text, *, bold=False, italic=False, color=None, size=None, align=None, after=None):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold, run.italic = bold, italic
    if color:
        run.font.color.rgb = color
    if size:
        run.font.size = Pt(size)
    if align:
        p.alignment = align
    if after is not None:
        p.paragraph_format.space_after = Pt(after)
    return p


def bullets(items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(3)
        if isinstance(item, tuple):
            lead = p.add_run(item[0])
            lead.bold = True
            p.add_run(item[1])
        else:
            p.add_run(item)


def page_break():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def add_field(paragraph, instruction):
    run = paragraph.add_run()
    for kind, text in (("begin", None), (None, instruction), ("end", None)):
        if kind:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), kind)
        else:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = text
        run._r.append(el)


# ---------- footer ----------
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
fr = footer.add_run("MeroAuction Audit and Security Report  |  Confidential  |  Page ")
fr.font.size = Pt(8.5)
fr.font.color.rgb = GREY
add_field(footer, "PAGE")
for r in footer.runs:
    r.font.size = Pt(8.5)
    r.font.color.rgb = GREY

# ======================= COVER =======================
for _ in range(5):
    doc.add_paragraph()
para("MeroAuction", bold=True, size=34, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
para("Audit and Security Report", bold=True, size=24, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, after=18)
para("Internal security review of the website, API, database and hosting configuration", size=12, color=GREY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=40)

cover = doc.add_table(rows=0, cols=2)
cover.style = "Table Grid"
cover.alignment = WD_TABLE_ALIGNMENT.CENTER
for k, v in (
    ("Application", "MeroAuction marketplace and auction platform"),
    ("Live site", "https://meroauction.com"),
    ("Report date", "15 November 2026"),
    ("Version", "1.0"),
    ("Review type", "Internal code, configuration and data review (not an independent penetration test)"),
    ("Classification", "Confidential. Do not publish or commit to a public repository."),
):
    cells = cover.add_row().cells
    set_cell(cells[0], k, bold=True, color="FFFFFF")
    shade(cells[0], "0F1C3F")
    set_cell(cells[1], v)
set_widths(cover, [4.0, 12.5])
page_break()

# ======================= 1. EXECUTIVE SUMMARY =======================
h1("1. Executive summary")
para(
    "This report records the security review of the MeroAuction platform carried out on 14 and 15 November 2026, the "
    "fixes applied during the review, and the work that remains. The review covered the Next.js website, the Node.js API, "
    "the Neon Postgres database, the Render hosting setup, e-mail through Resend, Google sign-in and the eSewa and "
    "Khalti payment integrations."
)
para("Headline results", bold=True, color=NAVY)
bullets(
    [
        ("20 findings recorded: ", "2 critical, 4 high, 7 medium, 6 low and 1 informational."),
        ("14 fixed and verified. ", "Both critical findings are fixed: demo sign-in could take over any account, and payment "
                                    "confirmations were not tied to the order amount."),
        ("5 remain open, all with a clear owner. ", "The most urgent is rotating the object storage credential that was "
                                                    "exposed in a public repository. The others are secret rotation, "
                                                    "going live with real payment keys, the session-token storage "
                                                    "method and the hosting plans."),
        ("Quality gates: ", "0 known vulnerabilities in production dependencies, no other secrets found in git history, "
                            "and 74 of 74 automated tests passing, including 9 tests that replay payment attacks."),
        ("Financial integrity: ", "the ledger is balanced (debits equal credits at NPR 115,093.10). One documented test "
                                  "entry of NPR 1,845.00 explains the only reconciliation difference."),
    ]
)
para("Overall assessment", bold=True, color=NAVY)
para(
    "After the fixes, the platform is suitable for continued testing and a controlled launch. It is not yet ready to "
    "take real money. Payments still use public sandbox settings, and the open items in section 8 must be closed first. "
    "The go-live checklist in section 9 lists exactly what to do."
)

h2("Findings at a glance")
table(
    ["Severity", "Total", "Fixed", "Open or mitigated"],
    [
        ["Critical", "2", "2", "0"],
        ["High", "4", "3", "1"],
        ["Medium", "7", "4", "3"],
        ["Low", "6", "5", "1"],
        ["Info", "1", "-", "-"],
        ["Total", "20", "14", "5"],
    ],
    [4.0, 3.0, 3.0, 3.0],
    badge_cols={0: (SEVERITY_FILL, SEVERITY_TEXT)},
)

# ======================= 2. SCOPE =======================
h1("2. Scope and method")
h2("2.1 In scope")
bullets(
    [
        "Website: Next.js application, security headers, sign-in and registration forms, session handling.",
        "API: authentication, social sign-in, verification codes, payments, ledger, rate limiting, configuration checks.",
        "Data: Neon Postgres (read-only queries, plus the account clean-up described in section 6).",
        "Integrations: Resend e-mail, Google sign-in, eSewa and Khalti payments, Neon Object Storage.",
        "Repository: full git history (57 commits at the time of scanning) searched for committed secrets.",
        "Hosting: Render service settings and environment variables, as described by the project owner.",
    ]
)
h2("2.2 Not in scope")
bullets(
    [
        "Independent penetration testing and load testing.",
        "Facebook and Apple sign-in (not enabled), and any mobile apps.",
        "Legal and regulatory compliance review, including data-protection law.",
        "Security of third-party platforms themselves (Render, Neon, Resend, Google, eSewa, Khalti).",
    ]
)
h2("2.3 Method")
table(
    ["Activity", "How it was done"],
    [
        ["Code review", "Manual review of authentication, social sign-in, payments, ledger and configuration code."],
        ["Dependency audit", "npm audit on production dependencies."],
        ["Secret scan", "Pattern search across every commit for API keys, tokens, private keys and database URLs."],
        ["Live checks", "API started locally in production mode to confirm blocked and failing requests."],
        ["Data review", "Read-only SQL on users, orders, payments and the ledger; reconciliation of totals."],
        ["Automated tests", "Full suite against an isolated copy of the database, including attack-replay tests."],
        ["Header check", "Production build served locally and response headers inspected."],
    ],
    [4.0, 12.5],
)

# ======================= 3. SYSTEM OVERVIEW =======================
h1("3. System overview")
table(
    ["Component", "Technology", "Notes"],
    [
        ["Website", "Next.js 16, React 19, Tailwind 4", "Served by Render; calls the API through same-origin /api/v1 rewrites."],
        ["API", "Node.js (plain http), server/*.mjs", "Runs in the same Render service as the website (start:all)."],
        ["Database", "Neon Postgres 18", "Project nexlo, region us-east-2. Free plan, 6-hour history window."],
        ["Files", "Neon Object Storage", "Buckets nexlo-db and uploads (public read)."],
        ["E-mail", "Resend", "Sender support@meroauction.com on the verified domain."],
        ["Payments", "eSewa and Khalti", "Currently in sandbox/test mode."],
        ["Sign-in", "Password, e-mail or phone codes, passkeys, Google", "Staff require two-factor. Facebook and Apple not enabled."],
        ["Domain and DNS", "Namecheap", "HTTPS through Render certificates, HSTS enabled."],
    ],
    [3.2, 5.3, 8.0],
)

# ======================= 4. CONTROLS =======================
h1("4. Security controls in place")
table(
    ["Area", "Control", "Evidence"],
    [
        ["Startup safety", "API refuses to start in production with a weak JWT secret, wildcard CORS, demo social sign-in, "
                           "the fixed verification code, or sandbox payment settings when PAYMENTS_LIVE=1.",
         "server/security/config-check.mjs and tests"],
        ["Passwords and sessions", "Passwords hashed. Session and challenge tokens stored only as SHA-256 hashes.",
         "Code review"],
        ["Two-factor", "Mandatory for staff. Enforced for any user who enabled it, including on social sign-in. Passkeys supported.",
         "Code review and tests"],
        ["Brute-force protection", "Rate limits on login, password reset and code flows.", "Rate-limit tests"],
        ["Transport and headers", "HTTPS, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, and a Content-Security-Policy in production.",
         "Production build header check"],
        ["CORS", "Allow-list of the site's own origins.", "security-cors tests"],
        ["Database access", "Parameterised queries throughout the code reviewed.", "Code review"],
        ["Payments", "Callbacks and webhooks verified against our own records, amounts and signatures.", "Payment tests (section 5)"],
        ["Ledger", "Every journal entry must balance or it is rejected.", "Ledger code and live data"],
        ["Dependencies", "No known vulnerabilities in production dependencies.", "npm audit, 15 Nov 2026"],
        ["Tests and data", "Database tests run only against an explicit test database, never production.", "server/test-db-guard.mjs"],
    ],
    [3.3, 8.2, 5.0],
)

# ======================= 5. FINDINGS =======================
h1("5. Findings")
h2("5.1 Summary table")

FINDINGS = [
    ("F-01", "Demo social sign-in allowed account takeover", "Critical", "Fixed", "Authentication"),
    ("F-02", "Payment confirmations not tied to order and amount", "Critical", "Fixed", "Payments"),
    ("F-03", "Fixed verification code accepted and shown", "High", "Fixed", "Authentication"),
    ("F-04", "Apple sign-in trusted an e-mail sent by the browser", "High", "Fixed", "Authentication"),
    ("F-05", "Test accounts, including two privileged staff accounts, in production", "High", "Fixed", "Data and access"),
    ("F-06", "Object storage credential committed to a public repository", "High", "Open", "Secrets"),
    ("F-07", "Google tokens not checked for audience or verified e-mail", "Medium", "Fixed", "Authentication"),
    ("F-08", "Facebook token check skipped without the app secret", "Medium", "Fixed", "Authentication"),
    ("F-09", "Social sign-in bypassed two-factor, and staff could use it", "Medium", "Fixed", "Authentication"),
    ("F-10", "Public sandbox keys used as payment defaults", "Medium", "Mitigated", "Payments"),
    ("F-11", "Secrets exposed in chat and screenshots", "Medium", "Open", "Secrets"),
    ("F-12", "No website CSP, and 2FA secrets sent to a third-party QR service", "Medium", "Fixed", "Website"),
    ("F-13", "Session token stored in browser localStorage", "Medium", "Open", "Website"),
    ("F-14", "File of production secrets in a cloud-synced folder", "Low", "Fixed", "Secrets"),
    ("F-15", "Production check did not block the fixed verification code", "Low", "Fixed", "Configuration"),
    ("F-16", "Failed callback could mark a paid payment as failed; webhook signature compared in non-constant time", "Low", "Fixed", "Payments"),
    ("F-17", "Reconciliation check gave a false imbalance", "Low", "Fixed", "Finance"),
    ("F-18", "Automated tests wrote orders and payments into production", "Low", "Fixed", "Data and access"),
    ("F-19", "Free hosting and database plans (sleep, short restore window)", "Low", "Open", "Infrastructure"),
    ("F-20", "Facebook and Apple sign-in not enabled", "Info", "Info", "Authentication"),
]
table(
    ["ID", "Finding", "Severity", "Status", "Area"],
    [list(f) for f in FINDINGS],
    [1.3, 8.0, 2.0, 2.2, 3.0],
    badge_cols={2: (SEVERITY_FILL, SEVERITY_TEXT), 3: (STATUS_FILL, STATUS_TEXT)},
)

h2("5.2 Detailed findings")

DETAILS = [
    ("F-01", "Demo social sign-in allowed account takeover", "Critical", "Fixed", [
        ("Description", "The endpoint /api/v1/auth/social/demo was built for QA. When Google, Apple or Facebook were not configured it "
                        "signed the caller in as any e-mail address. Production had no ALLOW_DEMO_SOCIAL setting, so the endpoint was reachable."),
        ("Impact", "Anyone could sign in as any customer or seller by typing their e-mail, with no password."),
        ("Fix", "Demo sign-in is now off in production unless ALLOW_DEMO_SOCIAL=1. The API refuses to start in production with that flag. "
                "Buttons for providers that are not configured are hidden."),
        ("Verification", "Local production-mode run: demo endpoint returned 403 and unconfigured providers returned 503. Configuration rules covered by unit tests."),
    ]),
    ("F-02", "Payment confirmations not tied to order and amount", "Critical", "Fixed", [
        ("Description", "The eSewa and Khalti return handlers and the public lookup endpoint marked an order as paid when the gateway "
                        "reported success. They did not confirm that the payment belonged to that order or matched its amount. The eSewa "
                        "handler also accepted the merchant code from the URL."),
        ("Impact", "An attacker could pay a small amount (or reuse someone else's payment) and have an expensive order marked paid, "
                   "receiving goods while the ledger recorded money that never arrived."),
        ("Fix", "The payment is now found from data stored when it started (Khalti payment ID, eSewa payment ID with order number). The amount "
                "must equal the order value. The merchant code always comes from server configuration. One gateway transaction cannot settle "
                "two payments. A failed callback can no longer change a completed payment. The public lookup no longer returns gateway details."),
        ("Verification", "Nine automated tests replay these attacks and all are rejected, while the legitimate flow still completes."),
    ]),
    ("F-03", "Fixed verification code accepted and shown", "High", "Fixed", [
        ("Description", "The code 123456 was pre-filled in forms, shown in hints and accepted by the server."),
        ("Impact", "Anyone could verify an account or pass a code step without access to the e-mail or phone."),
        ("Fix", "Removed from the whole site. The server accepts it only when ALLOW_STATIC_OTP=1, and the API refuses to start in production with that flag."),
        ("Verification", "Code review, configuration tests, and real codes now delivered through Resend."),
    ]),
    ("F-04", "Apple sign-in trusted an e-mail sent by the browser", "High", "Fixed", [
        ("Description", "If Apple's signed token had no e-mail, the server used an e-mail supplied by the browser and linked the Apple identity to the existing account with that address."),
        ("Impact", "Account takeover of any user whose e-mail was known."),
        ("Fix", "Only the e-mail inside Apple's signed token is used, and it must be verified. The Apple client ID is required for the token audience check."),
        ("Verification", "Code review. Apple sign-in is not currently enabled."),
    ]),
    ("F-05", "Test accounts, including two privileged staff accounts, in production", "High", "Fixed", [
        ("Description", "165 active accounts existed. 93 used test domains, including two staff accounts with admin access on example.com."),
        ("Impact", "Privileged accounts with guessable origins, and test data mixed into real customer data."),
        ("Fix", "A database backup branch was taken first. 87 accounts were deleted and 6 that own orders were soft-deleted so order and ledger history stays intact. Staff rights were removed from any retained account. Two staff accounts remain."),
        ("Follow-up", "33 further Gmail accounts look like tests and 22 phone-only accounts have no orders. Removal is awaiting the owner's decision."),
    ]),
    ("F-06", "Object storage credential committed to a public repository", "High", "Open", [
        ("Description", "DEPLOYMENT-GUIDE.md contained the access key ID and secret for Neon Object Storage from the first commit on 8 October 2026. The repository is public."),
        ("Impact", "Anyone could read, overwrite or delete files in the nexlo-db and uploads buckets, or host content under the bucket address."),
        ("Done", "The values were replaced with placeholders in the current files."),
        ("Remaining", "Rotate the credential in the Neon console and update AWS_SECRET_ACCESS_KEY in Render. The old value remains in git history and is harmless once rotated. Consider making the repository private. The planned move to a dedicated server (Appendix B) stores images on the server's own disk; the storage credential is then deleted instead of rotated."),
    ]),
    ("F-07", "Google tokens not checked for audience or verified e-mail", "Medium", "Fixed", [
        ("Description", "Google access tokens were accepted without checking they were issued to this application, and without checking the e-mail was verified."),
        ("Impact", "A token from another app could be replayed, and an unverified e-mail could claim an existing account."),
        ("Fix", "The token audience must equal the MeroAuction client ID and the e-mail must be verified."),
        ("Verification", "Code review and live sign-in test after configuring Google."),
    ]),
    ("F-08", "Facebook token check skipped without the app secret", "Medium", "Fixed", [
        ("Description", "Facebook token validation only ran when both the app ID and secret were set, otherwise any Facebook token was accepted."),
        ("Impact", "Tokens from any Facebook app could sign users in."),
        ("Fix", "Both values are required. Without them the provider is reported as not configured and the button is hidden."),
        ("Verification", "Configuration unit tests."),
    ]),
    ("F-09", "Social sign-in bypassed two-factor, and staff could use it", "Medium", "Fixed", [
        ("Description", "Signing in with Google, Apple or Facebook skipped the two-factor step, including for staff."),
        ("Impact", "Two-factor could be avoided by using a social account with the same e-mail."),
        ("Fix", "Staff are blocked from social sign-in. Other users who enabled two-factor now receive the same code step as with a password."),
        ("Verification", "Code review."),
    ]),
    ("F-10", "Public sandbox keys used as payment defaults", "Medium", "Mitigated", [
        ("Description", "If not overridden, the code uses the public Khalti sandbox key and eSewa sandbox secret and merchant code, and falls back to the Khalti sandbox when the live server rejects the key. Render currently has none of the payment variables set."),
        ("Impact", "Anyone can sign requests with these public values. This is acceptable while testing and unsafe for real money."),
        ("Mitigation", "Setting PAYMENTS_LIVE=1 makes the API refuse to start while any payment setting is a sandbox value, and disables the sandbox fallback."),
        ("Remaining", "Configure real eSewa and Khalti credentials, then set PAYMENTS_LIVE=1 at go-live."),
    ]),
    ("F-11", "Secrets exposed in chat and screenshots", "Medium", "Open", [
        ("Description", "Three Resend API keys and the Google OAuth client secret were shared in a chat and a screenshot."),
        ("Impact", "Anyone with access to those messages could send e-mail as the domain or use the Google secret."),
        ("Remaining", "Delete the three Resend keys and create one new key limited to meroauction.com. Add a new Google client secret and delete the old one. Update Render and the local .env files."),
    ]),
    ("F-12", "No website CSP, and 2FA secrets sent to a third-party QR service", "Medium", "Fixed", [
        ("Description", "The website sent no Content-Security-Policy. The authenticator set-up page sent the secret-bearing set-up link to an external QR image service."),
        ("Impact", "Weaker defence against injected scripts, and the second-factor secret was disclosed to a third party."),
        ("Fix", "A production CSP now restricts scripts, frames and connections to the site and the Google, Apple and Facebook sign-in hosts. QR codes are drawn locally in the browser."),
        ("Verification", "Production build served locally and header inspected."),
    ]),
    ("F-13", "Session token stored in browser localStorage", "Medium", "Open", [
        ("Description", "The session token is kept in localStorage, so injected script could read it."),
        ("Impact", "A cross-site scripting bug would allow session theft."),
        ("Mitigations", "The new CSP, and the only use of dangerouslySetInnerHTML escapes its content."),
        ("Recommendation", "Move to an HttpOnly, Secure, SameSite cookie with CSRF protection. This touches sign-in, CORS and every authenticated call, so it should be planned and tested as a separate change."),
    ]),
    ("F-14", "File of production secrets in a cloud-synced folder", "Low", "Fixed", [
        ("Description", ".env.render.api held production values and sat in a OneDrive-synced folder. It was never committed."),
        ("Fix", "The file was deleted. The values live only in Render."),
    ]),
    ("F-15", "Production check did not block the fixed verification code", "Low", "Fixed", [
        ("Description", "The start-up check blocked demo sign-in but not ALLOW_STATIC_OTP=1."),
        ("Fix", "The API now refuses to start in production if ALLOW_STATIC_OTP=1. Covered by a unit test."),
    ]),
    ("F-16", "Failed callback could mark a paid payment as failed; non-constant-time signature check", "Low", "Fixed", [
        ("Description", "An unauthenticated callback with bad data could set a completed eSewa payment to failed. The webhook signature was compared with ordinary string equality."),
        ("Fix", "Failures only affect pending payments. Signatures are compared in constant time."),
    ]),
    ("F-17", "Reconciliation check gave a false imbalance", "Low", "Fixed", [
        ("Description", "The finance page reported an imbalance because the check added up pending payments (NPR 372,252.78) and compared against net cash after payouts."),
        ("Fix", "It now compares completed payments with cash received and reports pending payments separately. See section 6.1 for the remaining documented difference."),
    ]),
    ("F-18", "Automated tests wrote orders and payments into production", "Low", "Fixed", [
        ("Description", "Database tests ran against whatever DATABASE_URL pointed at, which was the live database, creating test orders, payments and users."),
        ("Fix", "Database tests now run only when TEST_DATABASE_URL names a different database, and are skipped otherwise. Earlier test data was partly cleaned up with the account removal in F-05."),
    ]),
    ("F-19", "Free hosting and database plans", "Low", "Open", [
        ("Description", "Render runs on the free plan, which sleeps when idle, has limited memory and no uptime guarantee. Neon is on the free plan with a 6-hour point-in-time restore window."),
        ("Recommendation", "Move Render to the Starter plan. Consider a paid Neon plan for a longer restore window, and test a restore. A move to a dedicated VPS with nightly backups is being prepared as an alternative (Appendix B)."),
    ]),
    ("F-20", "Facebook and Apple sign-in not enabled", "Info", "Info", [
        ("Description", "Only Google sign-in is live and confirmed working. Facebook and Apple code paths are hardened and stay hidden until configured."),
        ("Recommendation", "Enable Facebook after its app review. Apple needs a paid developer account and is optional for a website."),
    ]),
]

for fid, title, sev, status, rows in DETAILS:
    t = doc.add_table(rows=1, cols=3)
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    head = t.rows[0].cells
    set_cell(head[0], f"{fid}  {title}", bold=True, color="FFFFFF", size=10)
    shade(head[0], "0F1C3F")
    set_cell(head[1], sev, bold=True, color=SEVERITY_TEXT[sev], align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(head[1], SEVERITY_FILL[sev])
    set_cell(head[2], status, bold=True, color=STATUS_TEXT[status], align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(head[2], STATUS_FILL[status])
    no_split(t.rows[0])
    for label, text in rows:
        cells = t.add_row().cells
        merged = cells[1].merge(cells[2])
        set_cell(cells[0], label, bold=True, size=9.5)
        shade(cells[0], "EEF1F7")
        set_cell(merged, text)
    set_widths(t, [3.0, 10.3, 3.2])
    # merged rows need explicit widths on the first cell only
    for row in t.rows[1:]:
        row.cells[0].width = Cm(3.0)
    doc.add_paragraph()

# ======================= 6. AUDIT =======================
h1("6. Audit results")
h2("6.1 Financial integrity (ledger and reconciliation)")
para("Figures read from the live database on 15 November 2026.", italic=True, color=GREY)
table(
    ["Check", "Result"],
    [
        ["Ledger totals", "Debits NPR 115,093.10 and credits NPR 115,093.10. Balanced."],
        ["Ledger size", "60 transactions, 121 entries, 0 orphan entries, 0 unbalanced transactions."],
        ["Completed payments", "56 payments totalling NPR 109,779.50 (eSewa 1 for NPR 1,921.00; Khalti 55 for NPR 107,858.50)."],
        ["Pending payments", "31 payments totalling NPR 372,252.78 (eSewa 9, Khalti 22). Never paid and never entered in the ledger."],
        ["Escrow account", "Net NPR 109,779.50, equal to completed payments."],
        ["Multi-order payment", "One payment of NPR 4,124.50 covers orders 15 and 16 (1,915.68 + 2,208.82). Consistent."],
        ["Payouts", "One paid payout of NPR 1,623.60, matching the ledger."],
        ["Documented exception", "Order 3 (9 Oct 2026, NPR 1,845.00) was released through the ledger with no payment record, from before the payments table existed. It is the only difference between completed payments and cash received. It is left in place to keep the audit trail intact."],
    ],
    [4.2, 12.3],
)
h2("6.2 Accounts and access")
table(
    ["Check", "Result"],
    [
        ["Active accounts before clean-up", "165"],
        ["Test-domain accounts removed", "93 (87 deleted, 6 soft-deleted because they own orders)"],
        ["Active accounts after clean-up", "72"],
        ["Active staff accounts", "2, both on real mailbox domains. Test staff accounts removed."],
        ["Still to review", "33 Gmail accounts that look like tests (2 have orders) and 22 phone-only accounts with no orders."],
        ["Backup taken before changes", "Neon branch created before deletion; two temporary branches are pending removal by the owner."],
    ],
    [5.2, 11.3],
)
h2("6.3 Dependencies and secrets")
table(
    ["Check", "Result"],
    [
        ["npm audit (production)", "0 vulnerabilities, 15 November 2026."],
        ["Git history secret scan", "57 commits searched at the time of scanning. One file held real credentials (F-06). No Resend, Google, database or other keys were found in history."],
        ["Environment files", "Real .env files are git-ignored. A secrets file in a synced folder was deleted (F-14)."],
    ],
    [5.2, 11.3],
)
h2("6.4 Automated test results")
table(
    ["Suite", "Result"],
    [
        ["Full test suite (one file at a time, isolated database copy)", "74 of 74 passed"],
        ["Payment attack replays", "9 of 9 rejected correctly (wrong amount, foreign payment ID, merchant code from URL, replayed transaction, forged order reference, failed-callback tampering)"],
        ["Social sign-in configuration rules", "7 of 7 passed"],
        ["Production configuration checks", "Pass, including the static code and payments go-live gate"],
        ["Type check and production build", "Pass"],
    ],
    [8.0, 8.5],
)
para(
    "Note: without TEST_DATABASE_URL, database-backed tests are skipped by design. The test suite should be run with "
    "concurrency 1 (node --test --test-concurrency=1) because several tests share one buyer account.",
    italic=True, color=GREY,
)

# ======================= 7. CHANGE LOG =======================
h1("7. Changes made during the review")
table(
    ["Commit", "Summary"],
    [
        ["febbcf2", "Removed the fixed 123456 verification code from the site; server accepts it only with ALLOW_STATIC_OTP=1."],
        ["89a7d60", "Hardened social sign-in: demo off in production, verified Google and Apple tokens, two-factor and staff rules, hidden unconfigured buttons."],
        ["ba2b66a", "Fixed the gateway reconciliation check."],
        ["9586631", "Website CSP, local QR codes for authenticator set-up, block ALLOW_STATIC_OTP in production, tests no longer touch the live database."],
        ["1881936", "Payments: confirmations bound to our own records and amounts, merchant code ignored from URL, PAYMENTS_LIVE go-live gate, leaked keys removed from docs."],
    ],
    [2.5, 14.0],
)

# ======================= 8. REMAINING =======================
h1("8. Open items and recommendations")
table(
    ["#", "Action", "Owner", "When", "Finding"],
    [
        ["1", "Rotate the Neon Object Storage credential and update AWS_SECRET_ACCESS_KEY in Render. Test an image upload. After the planned VPS move (Appendix B) delete the credential instead.", "Project owner", "Immediately", "F-06"],
        ["2", "Delete the three exposed Resend keys, create one new domain-limited key, update Render and local .env files.", "Project owner", "Immediately", "F-11"],
        ["3", "Add a new Google client secret and delete the old one.", "Project owner", "Immediately", "F-11"],
        ["4", "Confirm ALLOW_STATIC_OTP and ALLOW_DEMO_SOCIAL are unset or 0 in Render.", "Project owner", "Immediately", "F-01, F-03"],
        ["5", "Move Render to the Starter plan, or complete the planned move to a dedicated VPS (Appendix B).", "Project owner", "This week", "F-19"],
        ["6", "Decide on removing the 33 test-looking Gmail and 22 phone-only accounts.", "Project owner", "This week", "F-05"],
        ["7", "Delete the two temporary Neon branches once they are no longer needed.", "Project owner", "This week", "F-05"],
        ["8", "Run external scans: securityheaders.com, SSL Labs, OWASP ZAP baseline. Attach results.", "Developer", "This week", "General"],
        ["9", "Move the session token to an HttpOnly cookie with CSRF protection.", "Developer", "30 days", "F-13"],
        ["10", "Add error monitoring and uptime alerts.", "Developer", "30 days", "General"],
        ["11", "Review the Neon plan and test a database restore.", "Project owner", "30 days", "F-19"],
        ["12", "Commission an independent penetration test.", "Project owner", "Before large-scale launch", "General"],
    ],
    [0.9, 8.4, 2.5, 2.6, 2.1],
)

# ======================= 9. GO-LIVE =======================
h1("9. Go-live checklist for real payments")
bullets(
    [
        "Obtain live merchant accounts and keys from eSewa and Khalti.",
        "In Render set KHALTI_SECRET_KEY, ESEWA_SECRET_KEY, ESEWA_MERCHANT_CODE, ESEWA_URL and ESEWA_VERIFY_URL to the live values, and remove any sandbox URLs.",
        "Set PAYMENTS_LIVE=1. The API will then refuse to start if any value is still a public sandbox default.",
        "Complete a small real payment end to end and confirm the order, payment, ledger entry and e-mail.",
        "Confirm the finance reconciliation shows completed payments equal to cash received.",
        "Confirm the open items 1 to 5 in section 8 are closed.",
        "Keep ALLOW_DEMO_SOCIAL and ALLOW_STATIC_OTP unset or 0.",
    ]
)

# ======================= 10. LIMITATIONS =======================
h1("10. Limitations")
para(
    "This is an internal review carried out by the development team using code inspection, configuration review, "
    "read-only data queries and automated tests. It is not an independent penetration test and does not certify the "
    "platform as secure. Findings reflect the state of the code and configuration on 15 November 2026. Items marked "
    "Open depend on actions in third-party consoles that were not performed as part of this review. New code, "
    "dependencies or configuration changes after this date are not covered."
)

h2("Appendix A. Security-related environment variables")
para("Names only. Never store values in documents or source control.", italic=True, color=GREY)
table(
    ["Variable", "Purpose", "Production value"],
    [
        ["JWT_SECRET", "Signs session tokens", "Random, 32+ characters"],
        ["CORS_ORIGIN", "Allowed website origins", "https://meroauction.com (no wildcard)"],
        ["RESEND_API_KEY, EMAIL_FROM", "E-mail delivery", "New domain-limited key; support@meroauction.com"],
        ["GOOGLE_CLIENT_ID", "Google sign-in audience", "Your client ID"],
        ["FACEBOOK_APP_ID, FACEBOOK_APP_SECRET", "Facebook sign-in (optional)", "Both required if used"],
        ["APPLE_CLIENT_ID, APPLE_REDIRECT_URI", "Apple sign-in (optional)", "Required if used"],
        ["ALLOW_DEMO_SOCIAL", "Demo social sign-in", "Unset or 0"],
        ["ALLOW_STATIC_OTP", "Fixed verification code", "Unset or 0"],
        ["PAYMENTS_LIVE", "Go-live payment gate", "1 once live keys are set"],
        ["KHALTI_SECRET_KEY, ESEWA_SECRET_KEY, ESEWA_MERCHANT_CODE", "Payment credentials", "Live values"],
        ["AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY", "Object storage", "Rotated credential"],
        ["TEST_DATABASE_URL", "Database tests only", "Never set in production"],
    ],
    [5.8, 5.2, 5.5],
)


page_break()
h2("Appendix B. Planned move to a dedicated server (VPS)")
para(
    "Status: PLANNED. Nothing in this appendix is live yet. The findings above keep their current status until the move "
    "is completed and checked. The deployment kit is in the repository under deploy/vps and was tested in part (see below).",
    italic=True,
    color=GREY,
)
para(
    "The website, API, database and uploaded images move from Render and Neon to one Namecheap VPS running Ubuntu 24.04 "
    "for meroauction.com. This removes the free-plan limits (F-19) and the Neon storage credential (F-06), and puts the "
    "data under the owner's direct control. It also moves responsibility for server upkeep to the project owner."
)
h3("B.1 Design")
table(
    ["Component", "How it runs", "Security notes"],
    [
        ["Web entrance", "nginx on ports 80 and 443; Let's Encrypt certificate that renews itself", "Only ports 22, 80 and 443 are open (firewall). Per-IP request limit on the API. Hidden files are never served."],
        ["Website", "Next.js on 127.0.0.1:3000 as a sandboxed service under its own user", "Not reachable from the internet except through nginx."],
        ["API", "Node.js on 127.0.0.1:4000 as a sandboxed service under its own user", "nginx overwrites the client address header, so clients cannot fake their IP for rate limiting."],
        ["Database", "PostgreSQL 18 on the same server, listening on localhost only", "Dedicated database user with a generated password. No public database port."],
        ["Uploaded images", "Files on the server disk, served by nginx at /uploads/", "Served with nosniff and a sandboxing policy. Path traversal is rejected (tested)."],
        ["KYC and appeal documents", "Private folder, owned by the API user, mode 700", "Never served by nginx; only the API can read them."],
        ["Secrets", "/etc/meroauction/*.env, readable by root and the API user only", "Generated on the server; not stored in the repository."],
        ["Backups", "Nightly database dump plus all files, 14 days, root-only", "A copy must also be kept off the server."],
        ["Server upkeep", "Automatic security updates, fail2ban, SSH key login (password login switched off)", "Owner must test a second SSH login before closing the first."],
    ],
    [3.4, 6.4, 6.7],
)
h3("B.2 What was tested before the move")
bullets(
    [
        "Image storage on local disk: write, read, delete and rejection of path traversal (automated script).",
        "Rewriting of image links in the database from the old storage address to /uploads/ on sample data, including JSON columns, leaving other links untouched (automated script).",
        "All 95 existing images (2,333,203 bytes) were downloaded from Neon and match the object list exactly.",
        "Shell scripts were syntax-checked. They have not yet been run on a real server, and the database restore from Neon has not been run yet.",
    ]
)
h3("B.3 Risks of the move and how they are handled")
table(
    ["Risk", "Handling"],
    [
        ["Everyone is signed out, or stored KYC document numbers become unreadable", "Keep the existing JWT_SECRET (and KYC_URL_SECRET if set) when moving."],
        ["E-mail stops working after the DNS change", "Replace only the A/CNAME records for the root and www. Keep every MX and TXT record, including Resend's DKIM record."],
        ["Data lost with the single server", "Nightly backups plus a required off-server copy; test a restore once."],
        ["Short downtime during deploys and restarts", "Quiet-hour cut-over, uptime monitor on /api/health, rollback by pointing DNS back to Render (Neon is not changed)."],
        ["Payment gateways restrict by IP", "Send the new server IP to eSewa and Khalti and run a sandbox payment before cut-over."],
        ["Data copy mistakes", "The copy tool only reads from Neon, refuses to overwrite a non-empty database, and prints row counts and the ledger balance check for comparison."],
    ],
    [6.2, 10.3],
)
h3("B.4 Findings affected once the move is complete")
bullets(
    [
        "F-06: closes when the Neon storage access key is deleted (nothing uses it any more) and the key is removed from local .env files.",
        "F-19: closes for the free-plan limits; restore capability must be shown by one tested backup restore.",
        "New items to track: off-server backup copy, SSH key login, and keeping the server updated.",
    ]
)

doc.save(str(OUT))
print("saved", OUT)
