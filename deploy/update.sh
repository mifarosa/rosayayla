#!/usr/bin/env bash
# Rolls out a new release. Run as the deploy user (needs passwordless sudo) after
# GitHub Actions has uploaded the release to ~/rosayayla/{web,server,deploy}.
#
#   bash ~/rosayayla/deploy/update.sh
set -euo pipefail

SRC="${SRC:-$HOME/rosayayla}"
DOMAIN="${DOMAIN:-rosayayla.mifarosa.com}"
log() { echo "[update] $*"; }

if [[ ! -f /etc/systemd/system/rosayayla.service ]] || ! command -v caddy >/dev/null; then
  log "First deploy: running install.sh"
  sudo DOMAIN="$DOMAIN" DEPLOY_USER="$(id -un)" bash "$SRC/deploy/install.sh"
fi

log "Web files"
rsync -a --delete "$SRC/web/" /opt/rosayayla/web/

log "Server bundle"
old_pkg="$(sha256sum /opt/rosayayla/server/package.json 2>/dev/null | cut -d' ' -f1 || true)"
rsync -a --delete --exclude node_modules "$SRC/server/" /opt/rosayayla/server/
new_pkg="$(sha256sum /opt/rosayayla/server/package.json | cut -d' ' -f1)"
if [[ "$old_pkg" != "$new_pkg" || ! -d /opt/rosayayla/server/node_modules ]]; then
  log "Installing native dependencies"
  (cd /opt/rosayayla/server && npm install --omit=dev --no-audit --no-fund)
fi

changed=0
if ! cmp -s "$SRC/deploy/rosayayla.service" /etc/systemd/system/rosayayla.service; then
  sudo install -m 644 "$SRC/deploy/rosayayla.service" /etc/systemd/system/rosayayla.service
  sudo systemctl daemon-reload
fi
if ! cmp -s "$SRC/deploy/Caddyfile" /etc/caddy/Caddyfile; then
  sudo install -m 644 "$SRC/deploy/Caddyfile" /etc/caddy/Caddyfile
  changed=1
fi
if [[ -n "${DOMAIN:-}" ]] && ! grep -qx "DOMAIN=$DOMAIN" /etc/caddy/rosayayla.env 2>/dev/null; then
  echo "DOMAIN=$DOMAIN" | sudo tee /etc/caddy/rosayayla.env >/dev/null
  sudo systemctl restart caddy
  changed=0
fi
[[ $changed -eq 1 ]] && sudo systemctl reload caddy

log "Restarting game server"
sudo systemctl restart rosayayla

for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:2567/health >/dev/null; then
    log "Healthy: $(curl -fsS http://127.0.0.1:2567/health)"
    exit 0
  fi
  sleep 1
done
log "Server did not become healthy; recent logs:"
sudo journalctl -u rosayayla -n 50 --no-pager
exit 1
