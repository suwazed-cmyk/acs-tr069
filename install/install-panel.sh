#!/usr/bin/env bash
# Installer PANEL modern (Node.js) — TERPISAH dari installer GenieACS.
# Prasyarat: GenieACS sudah terpasang & berjalan (NBI di 127.0.0.1:7557).
# Non-interaktif penuh. Jalankan sebagai root:  sudo bash install/install-panel.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(dirname "$SCRIPT_DIR")"

command -v node >/dev/null 2>&1 || { echo "Node.js tidak ditemukan — pasang GenieACS dulu (install.sh)."; exit 1; }
[[ -d /opt/genieacs ]] || { echo "/opt/genieacs tidak ada — pasang GenieACS dulu (install.sh)."; exit 1; }
id genieacs >/dev/null 2>&1 || { echo "User genieacs tidak ada — pasang GenieACS dulu (install.sh)."; exit 1; }

echo "==> Memasang panel (service genieacs-panel, port 3001)"
cp "$REPO_DIR/ui/panel.js" /opt/genieacs/panel.js
cp "$REPO_DIR/ui/systemd/genieacs-panel.service" /etc/systemd/system/
if [[ ! -f /opt/genieacs/panel.env ]]; then
  PANEL_PASS="$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 16)"
  cat > /opt/genieacs/panel.env <<EOF2
PORT=3001
NBI_URL=http://127.0.0.1:7557
PANEL_PASSWORD=${PANEL_PASS}
ONLINE_LIMIT=900
EOF2
  chmod 600 /opt/genieacs/panel.env
fi
chown genieacs:genieacs /opt/genieacs/panel.js
systemctl daemon-reload
systemctl enable --now genieacs-panel
ufw allow 3001/tcp comment 'GenieACS Panel' || true

echo
echo "Panel aktif: http://<IP-SERVER>:3001  (password di /opt/genieacs/panel.env)"
echo "Status:      systemctl status genieacs-panel"
