import { query } from "./db.mjs";
import { staffTicketQueueWhere, ticketNumber } from "./ticket-number.mjs";
import { noticeEmailHtml, sendTransactional } from "./mail.mjs";
import { sendSms } from "./sms.mjs";
import { inQuietHours } from "./commerce-rules.mjs";
import { publicFrontend } from "./public-urls.mjs";

const SPAM = /(whatsapp|viber|telegram|\b\d{10}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i;

export function looksLikeSpam(text) {
  return SPAM.test(String(text || ""));
}

function cleanText(value, fallback) {
  const text = String(value || "").trim();
  return text || fallback;
}

async function templateFor(type, title, body) {
  const fallbackTitle = cleanText(title, "MeroAuction update");
  const fallbackBody = cleanText(body, "Open MeroAuction to see the details.");
  try {
    const { rows } = await query(`SELECT email_subject, email_body FROM notification_templates WHERE type = $1`, [type]);
    const row = rows[0];
    if (row?.email_subject?.includes("{{title}}") || row?.email_body?.includes("{{body}}")) {
      return {
        title: String(row.email_subject || "").replace(/\{\{title\}\}/g, fallbackTitle) || fallbackTitle,
        body: String(row.email_body || "")
          .replace(/\{\{body\}\}/g, fallbackBody)
          .replace(/\{\{title\}\}/g, fallbackTitle) || fallbackBody,
      };
    }
  } catch {
    /* templates optional */
  }
  return { title: fallbackTitle, body: fallbackBody };
}

export async function notifyStaff(type, title, body, href, exceptUserId = null) {
  try {
    const { rows } = await query(
      `SELECT id FROM users WHERE is_staff = TRUE AND deleted_at IS NULL`,
    );
    const rendered = await templateFor(type, title, body);
    const skip = exceptUserId != null ? Number(exceptUserId) : null;
    for (const row of rows) {
      if (skip != null && Number(row.id) === skip) continue;
      await query(
        `INSERT INTO notifications (user_id, type, title, body, href) VALUES ($1, $2, $3, $4, $5)`,
        [row.id, type, rendered.title, rendered.body ?? "", href ?? null],
      );
    }
  } catch (err) {
    console.warn("[notify] staff", err.message);
  }
}

export async function dismissStaffTicketNotifications(ticket) {
  const number = ticket?.ticket_number || ticketNumber(ticket?.id);
  if (!number) return;
  await query(
    `UPDATE notifications SET read_at = NOW()
     WHERE type = 'ticket' AND read_at IS NULL AND title LIKE $1`,
    [`${number}%`],
  );
}

export async function notify(userId, type, title, body, href) {
  if (!userId) return;
  let prefs = { email_enabled: true, sms_enabled: false, in_app_enabled: true, quiet_hours: null };
  try {
    const { rows } = await query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [userId]);
    if (rows[0]) prefs = rows[0];
  } catch {
    /* table may not exist yet */
  }
  const rendered = await templateFor(type, title, body);
  const quiet = inQuietHours(prefs.quiet_hours);
  if (prefs.in_app_enabled !== false) {
    await query(
      `INSERT INTO notifications (user_id, type, title, body, href) VALUES ($1, $2, $3, $4, $5)`,
      [userId, type, rendered.title, rendered.body ?? "", href ?? null],
    );
  }
  if (prefs.email_enabled !== false && !quiet) {
    try {
      const user = await query(`SELECT email FROM users WHERE id = $1`, [userId]);
      const email = user.rows[0]?.email;
      if (email) {
        await sendNotice(email, rendered.title, rendered.body, href);
      }
    } catch (err) {
      console.warn("[notify] email failed", err.message);
    }
  }
  if (prefs.sms_enabled && !quiet) {
    try {
      const user = await query(`SELECT phone FROM users WHERE id = $1`, [userId]);
      if (user.rows[0]?.phone) await sendSms(user.rows[0].phone, `${rendered.title}: ${rendered.body || ""}`.slice(0, 160));
    } catch (err) {
      console.warn("[notify] sms failed", err.message);
    }
  }
}

async function sendNotice(to, title, body, href) {
  const origin = publicFrontend();
  const link = href ? (String(href).startsWith("http") ? href : `${origin}${href}`) : origin;
  const html = noticeEmailHtml({
    title,
    description: body,
    href: link,
    iconUrl: `${origin}/meroauction-mark.png`,
  });
  await sendTransactional({
    to,
    subject: `${title}`,
    text: `${title}\n\n${body || ""}\n\n${link}`,
    html,
  });
}

export async function handleNotify(method, pathParts, auth, body, searchParams) {
  if (pathParts[0] !== "notifications") return null;
  if (!auth) return { status: 401, body: { error: "Sign in required" } };
  if (method === "GET" && pathParts[0] === "notifications" && !pathParts[1]) {
    const { rows } = await query(
      `SELECT n.id, n.type, n.title, n.body, n.href, n.read_at, n.created_at
       FROM notifications n
       WHERE n.user_id = $1 AND n.read_at IS NULL
         AND (
           n.type <> 'ticket'
           OR EXISTS (
             SELECT 1 FROM support_tickets t
             WHERE ${staffTicketQueueWhere("t")}
               AND n.title LIKE 'TKT-' || LPAD(t.id::text, 6, '0') || '%'
           )
         )
       ORDER BY n.created_at DESC LIMIT 40`,
      [auth.user_id],
    );
    return { status: 200, body: { data: rows, unread: rows.length } };
  }
  if (method === "POST" && pathParts[0] === "notifications" && pathParts[1] === "read") {
    const id = Number(body?.id);
    if (Number.isInteger(id) && id > 0) {
      await query(
        `UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND id = $2 AND read_at IS NULL`,
        [auth.user_id, id],
      );
    } else {
      await query(`UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`, [auth.user_id]);
    }
    const unread = await query(
      `SELECT COUNT(*)::int AS c
       FROM notifications n
       WHERE n.user_id = $1 AND n.read_at IS NULL
         AND (
           n.type <> 'ticket'
           OR EXISTS (
             SELECT 1 FROM support_tickets t
             WHERE ${staffTicketQueueWhere("t")}
               AND n.title LIKE 'TKT-' || LPAD(t.id::text, 6, '0') || '%'
           )
         )`,
      [auth.user_id],
    );
    return { status: 200, body: { data: { ok: true, unread: unread.rows[0]?.c || 0 } } };
  }
  if (method === "GET" && pathParts[0] === "notifications" && pathParts[1] === "preferences") {
    const { rows } = await query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [auth.user_id]);
    return { status: 200, body: { data: rows[0] || { email_enabled: true, sms_enabled: false, in_app_enabled: true } } };
  }
  if (method === "PATCH" && pathParts[0] === "notifications" && pathParts[1] === "preferences") {
    await query(
      `INSERT INTO notification_preferences (user_id, email_enabled, sms_enabled, in_app_enabled, quiet_hours)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET email_enabled = EXCLUDED.email_enabled, sms_enabled = EXCLUDED.sms_enabled, in_app_enabled = EXCLUDED.in_app_enabled, quiet_hours = EXCLUDED.quiet_hours`,
      [auth.user_id, body.email !== false, Boolean(body.sms), body.inApp !== false, body.quietHours || body.quiet_hours || null],
    );
    return { status: 200, body: { data: { saved: true } } };
  }
  return null;
}
