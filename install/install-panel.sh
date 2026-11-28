#!/usr/bin/env bash
# Installer PANEL modern (Node.js) — TERPISAH dari installer ACS-Pro.
# Prasyarat: GenieACS sudah terpasang & berjalan (NBI di 127.0.0.1:7557).
# Tanpa pertanyaan; dilengkapi progress bar 0-100% sendiri (terpisah
# dari bar installer ACS-Pro). Jalankan sebagai root:
#   sudo bash install/install-panel.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(dirname "$SCRIPT_DIR")"

command -v node >/dev/null 2>&1 || { echo "Node.js tidak ditemukan — pasang ACS-Pro dulu (install.sh)."; exit 1; }
[[ -d /opt/genieacs ]] || { echo "/opt/genieacs tidak ada — pasang ACS-Pro dulu (install.sh)."; exit 1; }
id genieacs >/dev/null 2>&1 || { echo "User genieacs tidak ada — pasang ACS-Pro dulu (install.sh)."; exit 1; }

# ================= Progress bar 0-100% (panel) =================
# Pola yang sama dengan installer ACS-Pro: bar merayap selama tahap
# berjalan dan melompat ke bobot tahap saat selesai; output tahap
# disimpan ke log dan ditampilkan ekornya bila ada tahap yang gagal.
LOG_INSTAL="/tmp/acspro-panel-install.log"
: > "$LOG_INSTAL"
PERSEN=0
ANIM_PID=""
gambar_bar() {
  local p=$1 terisi=$(( $1 * 30 / 100 )) bar="" i
  for ((i = 0; i < terisi; i++)); do bar+="█"; done
  for ((i = terisi; i < 30; i++)); do bar+="░"; done
  printf '\r[%s] %3d%%  %s\033[K' "$bar" "$p" "$2"
}
hentikan_anim() {
  if [[ -n "$ANIM_PID" ]]; then
    kill "$ANIM_PID" 2>/dev/null || true
    wait "$ANIM_PID" 2>/dev/null || true
    ANIM_PID=""
  fi
}
trap hentikan_anim EXIT
langkah() { # $1 label  $2 persen-akhir tahap  $3 fungsi tahap
  local label="$1" target="$2" fn="$3" mulai=$PERSEN rc=0
  if [[ -t 1 ]]; then
    (
      ANIM_P=$mulai
      while (( ANIM_P < target - 1 )); do
        gambar_bar "$ANIM_P" "$label"
        sleep 1
        ANIM_P=$((ANIM_P + 1))
      done
    ) &
    ANIM_PID=$!
  else
    echo "==> $label"
  fi
  "$fn" >>"$LOG_INSTAL" 2>&1 || rc=$?
  hentikan_anim
  if (( rc != 0 )); then
    printf '\nGAGAL pada tahap: %s (kode %d). 40 baris terakhir log:\n' "$label" "$rc"
    tail -n 40 "$LOG_INSTAL" || true
    exit "$rc"
  fi
  PERSEN=$target
  if [[ -t 1 ]]; then gambar_bar "$PERSEN" "$label — selesai"; printf '\n'; else echo "    selesai (${PERSEN}%)"; fi
}

# ================= Tahap-tahap pemasangan panel =================
t_salin() {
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
}
t_layanan() {
  systemctl daemon-reload
  systemctl enable --now genieacs-panel
  ufw allow 3001/tcp comment 'GenieACS Panel' || true
}

echo "Memasang panel modern ACS-Pro (port 3001)..."
langkah "Menyalin panel & menyiapkan environment" 55 t_salin
langkah "Mengaktifkan layanan panel"              100 t_layanan

echo
echo "Panel selesai terpasang (100%): http://<IP-SERVER>:3001  (password di /opt/genieacs/panel.env)"
echo "Status:  systemctl status genieacs-panel"
echo "Log pemasangan: $LOG_INSTAL"
