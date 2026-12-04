#!/usr/bin/env bash
# Update the live site to the latest code on GitHub. Run as root on the VPS:
#   bash /var/www/meroauction/app/deploy/vps/deploy.sh
# Steps: pull code -> install -> database migrations -> build website -> restart -> health check.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run as root."; exit 1; }

APP_USER="meroauction"
APP_DIR="/var/www/meroauction/app"
BRANCH="${BRANCH:-main}"
cd "$APP_DIR"

say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
# runuser (not sudo): works on Ubuntu and AlmaLinux. HOME is set so npm can use its cache.
as_app() { runuser -u "$APP_USER" -- env HOME="/var/www/meroauction" bash -c "$*"; }

say "Pull latest code ($BRANCH)"
as_app "cd $APP_DIR && git fetch --quiet origin $BRANCH && git reset --hard origin/$BRANCH"

say "Install dependencies"
# onnxruntime-node (used for optional background removal) tries to download GPU files that do not exist; skip them. The CPU version is bundled.
as_app "cd $APP_DIR && npm_config_onnxruntime_node_install_cuda=skip npm ci --no-audit --no-fund"

say "Database migrations (only new ones are applied)"
as_app "cd $APP_DIR && set -a && . /etc/meroauction/api.env && set +a && npm run db:migrate"

say "Catalog categories (Banknotes & Coins, Stamps, …)"
as_app "cd $APP_DIR && set -a && . /etc/meroauction/api.env && set +a && node scripts/seed-taxonomy.mjs --retire-old"

say "Build website"
as_app "cd $APP_DIR && set -a && . /etc/meroauction/web.env && set +a && NODE_OPTIONS=--max-old-space-size=1536 npm run build"

say "Service definitions"
cp "$APP_DIR/deploy/vps/meroauction-api.service" \
   "$APP_DIR/deploy/vps/meroauction-web.service" \
   "$APP_DIR/deploy/vps/meroauction-web2.service" \
   /etc/systemd/system/
systemctl daemon-reload
systemctl enable meroauction-api meroauction-web meroauction-web2 >/dev/null

# Point nginx at both Next.js processes without replacing the live file (Certbot owns the HTTPS blocks).
for conf in /etc/nginx/conf.d/meroauction.conf /etc/nginx/sites-available/meroauction; do
  [ -f "$conf" ] || continue
  if grep -q '127.0.0.1:3001' "$conf"; then
    continue
  fi
  perl -i -0pe 's/upstream\s+mero_web\s*\{[^}]*\}/upstream mero_web {\n    least_conn;\n    server 127.0.0.1:3000;\n    server 127.0.0.1:3001;\n    keepalive 16;\n}/s' "$conf"
done
# Testing: do not let phones or laptops keep HTML, JS, or upload copies.
# Later set ENABLE_BROWSER_CACHE=1 and restore expires 1y on /uploads/.
for conf in /etc/nginx/conf.d/meroauction.conf /etc/nginx/sites-available/meroauction /etc/nginx/sites-enabled/meroauction; do
  [ -f "$conf" ] || continue
  perl -i -pe 's/expires 1y;/expires -1;/' "$conf"
  perl -i -pe 's/add_header Cache-Control "public, max-age=31536000, immutable" always;/add_header Cache-Control "no-store, no-cache, must-revalidate, max-age=0" always;/' "$conf"
done

if nginx -t >/dev/null 2>&1; then
  systemctl reload nginx
else
  echo "nginx config check failed; not reloading. Edit upstream mero_web to include 127.0.0.1:3001"
fi

say "Restart"
systemctl restart meroauction-api
systemctl restart meroauction-web
systemctl restart meroauction-web2

say "Health check"
ok=0
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://127.0.0.1:4000/health \
    && curl -fsS -o /dev/null http://127.0.0.1:3000/api/health \
    && curl -fsS -o /dev/null http://127.0.0.1:3001/api/health; then
    ok=1
    break
  fi
  sleep 2
done
if [ "$ok" -ne 1 ]; then
  echo "Health check FAILED. Look at the logs:"
  echo "  journalctl -u meroauction-api -n 80 --no-pager"
  echo "  journalctl -u meroauction-web -n 80 --no-pager"
  echo "  journalctl -u meroauction-web2 -n 80 --no-pager"
  exit 1
fi
echo "API and website (2 processes) are up. Deployed commit: $(git -C "$APP_DIR" rev-parse --short HEAD)"
