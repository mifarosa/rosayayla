#!/usr/bin/env bash
# One-time server setup for Ubuntu (Oracle Cloud E2.1.Micro tested layout).
# Installs Node.js LTS, pnpm and Caddy, opens ports 80/443 in iptables, creates
# the service user and directories. Safe to run again (idempotent).
#
#   sudo DOMAIN=rosayayla.mifarosa.com DEPLOY_USER=ubuntu bash install.sh
#
# update.sh runs this automatically on the first deploy.
set -euo pipefail

DOMAIN="${DOMAIN:-rosayayla.mifarosa.com}"
DEPLOY_USER="${DEPLOY_USER:-${SUDO_USER:-ubuntu}}"
NODE_MAJOR="${NODE_MAJOR:-22}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ $EUID -ne 0 ]]; then
  echo "Run as root (sudo)." >&2
  exit 1
fi

log() { echo "[install] $*"; }
export DEBIAN_FRONTEND=noninteractive

log "Base packages"
apt-get update -y
apt-get install -y curl ca-certificates gnupg rsync debian-keyring debian-archive-keyring \
  apt-transport-https iptables-persistent netfilter-persistent build-essential python3

# 1 GB RAM: a swap file keeps npm installs and spikes from hitting the OOM killer.
if ! swapon --show | grep -q .; then
  log "Creating 2G swap file"
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v node >/dev/null || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt "$NODE_MAJOR" ]]; then
  log "Installing Node.js $NODE_MAJOR"
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
command -v pnpm >/dev/null || { log "Installing pnpm"; npm install -g pnpm@10; }

if ! command -v caddy >/dev/null; then
  log "Installing Caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' |
    gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

# Oracle's Ubuntu images ship iptables rules that reject everything except SSH.
log "Opening ports 80 and 443"
for port in 80 443; do
  iptables -C INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null ||
    iptables -I INPUT 5 -p tcp -m state --state NEW --dport "$port" -j ACCEPT
done
iptables -C INPUT -p udp --dport 443 -j ACCEPT 2>/dev/null ||
  iptables -I INPUT 5 -p udp --dport 443 -j ACCEPT # HTTP/3
netfilter-persistent save

log "Service user and directories"
id rosayayla >/dev/null 2>&1 ||
  useradd --system --home-dir /var/lib/rosayayla --shell /usr/sbin/nologin rosayayla
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" /opt/rosayayla /opt/rosayayla/web /opt/rosayayla/server
install -d -o rosayayla -g rosayayla -m 750 /var/lib/rosayayla
install -d /etc/rosayayla /var/log/caddy
[[ -f /etc/rosayayla/server.env ]] || echo "# Overrides for the game server, e.g. TURN_SECONDS=90" > /etc/rosayayla/server.env
chown caddy:caddy /var/log/caddy

log "Caddy and systemd configuration (domain: $DOMAIN)"
echo "DOMAIN=$DOMAIN" > /etc/caddy/rosayayla.env
mkdir -p /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/rosayayla.conf <<UNIT
[Service]
EnvironmentFile=/etc/caddy/rosayayla.env
UNIT
install -m 644 "$HERE/Caddyfile" /etc/caddy/Caddyfile
install -m 644 "$HERE/rosayayla.service" /etc/systemd/system/rosayayla.service
systemctl daemon-reload
systemctl enable rosayayla caddy
systemctl restart caddy

log "Done. Deploy the app with update.sh (GitHub Actions does this)."
