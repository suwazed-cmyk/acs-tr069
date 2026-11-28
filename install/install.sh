#!/usr/bin/env bash
# Installer GenieACS — Ubuntu 22.04/24.04 & Debian 12
# Mengikuti panduan resmi: https://docs.genieacs.com/en/latest/installation-guide.html
# Jalankan sebagai root:  sudo bash install/install.sh
set -euo pipefail

# Serba non-interaktif: tidak ada tombol/prompt konfirmasi di mana pun.
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
export APT_LISTCHANGES_FRONTEND=none

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi

# Deteksi codename untuk repo MongoDB
. /etc/os-release
case "$VERSION_CODENAME" in
  jammy|noble) MONGO_REPO="deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu ${VERSION_CODENAME}/mongodb-org/7.0 multiverse" ;;
  bookworm)    MONGO_REPO="deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/7.0 main" ;;
  *) echo "OS tidak didukung skrip ini: $PRETTY_NAME (pakai panduan manual docs/01)"; exit 1 ;;
esac

echo "==> Update & alat dasar"
apt update && apt -y install curl gnupg git ufw

echo "==> Node.js 20 LTS"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt -y install nodejs

echo "==> MongoDB 7.0"
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor --yes
echo "$MONGO_REPO" > /etc/apt/sources.list.d/mongodb-org-7.0.list
apt update && apt -y install mongodb-org
systemctl enable --now mongod

echo "==> GenieACS (rilis 1.2.x terbaru dari NPM)"
npm install -g genieacs@1.2

echo "==> User, folder, environment"
id genieacs &>/dev/null || useradd --system --no-create-home --user-group genieacs
mkdir -p /opt/genieacs/ext /var/log/genieacs
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(dirname "$SCRIPT_DIR")"
[[ -f /opt/genieacs/genieacs.env ]] || cp "$SCRIPT_DIR/genieacs.env.example" /opt/genieacs/genieacs.env
# GENIEACS_UI_JWT_SECRET wajib diisi agar login UI bekerja (v1.2.16) — buat acak otomatis bila belum ada.
if ! grep -q '^GENIEACS_UI_JWT_SECRET=.\{16,\}' /opt/genieacs/genieacs.env; then
  JWT_SECRET="$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48)"
  sed -i '/^#\?GENIEACS_UI_JWT_SECRET=/d' /opt/genieacs/genieacs.env
  echo "GENIEACS_UI_JWT_SECRET=${JWT_SECRET}" >> /opt/genieacs/genieacs.env
fi
chown genieacs:genieacs /opt/genieacs/ext /var/log/genieacs

echo "==> Tema modern UI resmi (murni tampilan — theme/apply-theme.sh)"
# Menempelkan theme/genieacs-theme.css ke app-*.css paket npm. Bila
# gagal, instalasi TETAP lanjut dengan UI bawaan (tema bukan fungsi).
bash "$REPO_DIR/theme/apply-theme.sh" || echo "PERINGATAN: tema gagal dipasang — UI tetap bawaan GenieACS, instalasi dilanjutkan."

echo "==> Unit systemd"
cp "$SCRIPT_DIR/systemd/"*.service /etc/systemd/system/
systemctl daemon-reload
for s in cwmp nbi fs ui; do systemctl enable --now genieacs-$s; done

echo "==> Firewall (7547 publik untuk ONT; 3000 TIDAK dibuka — buka manual dari IP admin Anda)"
ufw allow 7547/tcp comment 'GenieACS CWMP' || true

echo "==> Import konfigurasi mode final (provision + preset + virtual parameter)"
echo "    Lewati dengan: GENIEACS_SKIP_IMPORT=1 sudo bash install/install.sh"
if [[ "${GENIEACS_SKIP_IMPORT:-0}" != "1" ]]; then
  # Tunggu MongoDB siap
  for i in $(seq 1 30); do mongosh --quiet --eval 'db.runCommand({ping:1})' >/dev/null 2>&1 && break || sleep 1; done
  bash "$SCRIPT_DIR/import-config.sh"
fi

echo
echo "Selesai. Cek status:  systemctl status genieacs-cwmp genieacs-nbi genieacs-fs genieacs-ui"
echo "UI resmi GenieACS : http://<IP-SERVER>:3000  (admin/admin — GANTI password setelah login pertama)"
echo "Kredensial TR-069 : /opt/genieacs/TR069-CREDENTIALS.txt (root saja)"
echo "Batasi akses UI dari IP admin Anda bila perlu:  ufw allow from <IP-ANDA> to any port 3000 proto tcp"
