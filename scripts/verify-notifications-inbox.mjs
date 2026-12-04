import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

const api = read("server/notify.mjs");
const bell = read("src/components/notifications/NotificationBell.tsx");
const admin = read("src/components/admin/AdminChrome.tsx");
const account = read("src/components/account/AccountChrome.tsx");
const header = read("src/components/SiteHeader.tsx");

assert.match(api, /WHERE user_id = \$1 AND read_at IS NULL/);
assert.match(api, /UPDATE notifications SET read_at = NOW\(\) WHERE user_id = \$1 AND id = \$2 AND read_at IS NULL/);
assert.match(api, /UPDATE notifications SET read_at = NOW\(\) WHERE user_id = \$1 AND read_at IS NULL/);
assert.match(api, /body\?\.id/);

assert.match(bell, /dismissSeen/);
assert.match(bell, /closeInbox/);
assert.match(bell, /JSON\.stringify\(id \? \{ id \} : \{\}\)/);
assert.match(bell, /setRows\(\[\]\)/);
assert.match(bell, /prev\.filter\(\(row\) => row\.id !== id\)/);
assert.match(bell, /await dismissSeen\(\);\s*setOpen\(false\)/);
assert.match(bell, /onClick=\{\(\) => void closeInbox\(\)\}/);
assert.match(bell, /dismissSeen\(row\.id\)\.then\(\(\) => closeInbox\(\)\)/);
assert.doesNotMatch(bell, /prev\.map\(\(row\) => \(\{ \.\.\.row, read_at/);

assert.match(admin, /<NotificationBell variant="staff"/);
assert.match(account, /<NotificationBell \/>/);
assert.match(header, /<NotificationBell \/>/);

console.log("notifications inbox: GET unread only, mark-one and mark-all, same bell for admin + seller + header");
