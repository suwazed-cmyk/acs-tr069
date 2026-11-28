#!/usr/bin/env bash
# Installer ACS-Pro (GenieACS) — Ubuntu 22.04/24.04 & Debian 12
# Mengikuti panduan resmi: https://docs.genieacs.com/en/latest/installation-guide.html
# Jalankan sebagai root:  sudo bash install/install.sh
#
# Pemasangan ACS-Pro sendiri TANPA pertanyaan apa pun dan dilengkapi
# progress bar 0-100%. Satu-satunya pertanyaan muncul di PALING AKHIR:
# tawaran memasang panel modern (opsional, jawab [y/n]) — panel tetap
# paket terpisah dan bisa dipasang kapan pun dengan install-panel.sh.
set -euo pipefail

# Serba non-interaktif: tidak ada tombol/prompt konfirmasi di mana pun.
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
export APT_LISTCHANGES_FRONTEND=none

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(dirname "$SCRIPT_DIR")"

# Deteksi codename untuk repo MongoDB
. /etc/os-release
case "$VERSION_CODENAME" in
  jammy|noble) MONGO_REPO="deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu ${VERSION_CODENAME}/mongodb-org/7.0 multiverse" ;;
  bookworm)    MONGO_REPO="deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/7.0 main" ;;
  *) echo "OS tidak didukung skrip ini: $PRETTY_NAME (pakai panduan manual docs/01)"; exit 1 ;;
esac

# ================= Progress bar 0-100% =================
# Setiap tahap punya bobot persen. Selama tahap berjalan, bar merayap
# perlahan mendekati bobot akhir tahap itu; saat tahap selesai bar
# melompat tepat ke bobotnya. Output perintah tahap disimpan ke log
# agar bar bersih; bila tahap gagal, ekor log ditampilkan dan
# installer berhenti dengan kode yang sama. Bila stdout bukan
# terminal (mis. keluaran disalurkan ke berkas), tampil garis biasa.
LOG_INSTAL="/tmp/acspro-install.log"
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
        sleep 2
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

# ================= Tahap-tahap pemasangan =================
t_alat() {
  apt update && apt -y install curl gnupg git ufw
}
t_node() {
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt -y install nodejs
}
t_mongo() {
  curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor --yes
  echo "$MONGO_REPO" > /etc/apt/sources.list.d/mongodb-org-7.0.list
  apt update && apt -y install mongodb-org
  systemctl enable --now mongod
}
t_genieacs() {
  npm install -g genieacs@1.2
}
t_env() {
  id genieacs &>/dev/null || useradd --system --no-create-home --user-group genieacs
  mkdir -p /opt/genieacs/ext /var/log/genieacs
  [[ -f /opt/genieacs/genieacs.env ]] || cp "$SCRIPT_DIR/genieacs.env.example" /opt/genieacs/genieacs.env
  # GENIEACS_UI_JWT_SECRET wajib diisi agar login UI bekerja (v1.2.16) — buat acak otomatis bila belum ada.
  if ! grep -q '^GENIEACS_UI_JWT_SECRET=.\{16,\}' /opt/genieacs/genieacs.env; then
    JWT_SECRET="$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48)"
    sed -i '/^#\?GENIEACS_UI_JWT_SECRET=/d' /opt/genieacs/genieacs.env
    echo "GENIEACS_UI_JWT_SECRET=${JWT_SECRET}" >> /opt/genieacs/genieacs.env
  fi
  chown genieacs:genieacs /opt/genieacs/ext /var/log/genieacs
}
t_tema() {
  # Tema modern UI resmi (murni tampilan — theme/apply-theme.sh).
  # Bila gagal, instalasi TETAP lanjut dengan UI bawaan.
  bash "$REPO_DIR/theme/apply-theme.sh" || echo "PERINGATAN: tema gagal dipasang — UI tetap bawaan GenieACS, instalasi dilanjutkan."
}
t_systemd() {
  cp "$SCRIPT_DIR/systemd/"*.service /etc/systemd/system/
  systemctl daemon-reload
  for s in cwmp nbi fs ui; do systemctl enable --now genieacs-$s; done
}
t_firewall() {
  ufw allow 7547/tcp comment 'GenieACS CWMP' || true
}
t_import() {
  if [[ "${GENIEACS_SKIP_IMPORT:-0}" == "1" ]]; then
    echo "Impor konfigurasi dilewati (GENIEACS_SKIP_IMPORT=1)."
    return 0
  fi
  # Tunggu MongoDB siap
  for i in $(seq 1 30); do mongosh --quiet --eval 'db.runCommand({ping:1})' >/dev/null 2>&1 && break || sleep 1; done
  bash "$SCRIPT_DIR/import-config.sh"
}

echo "Memasang ACS-Pro (GenieACS + konfigurasi mode manual)..."
langkah "Menyiapkan alat dasar"        10 t_alat
langkah "Memasang Node.js 20"          25 t_node
langkah "Memasang MongoDB 7.0"         50 t_mongo
langkah "Memasang GenieACS"            70 t_genieacs
langkah "Menyiapkan user & environment" 76 t_env
langkah "Memasang tema ACS-Pro"        80 t_tema
langkah "Mengaktifkan layanan"         86 t_systemd
langkah "Mengatur firewall"            88 t_firewall
echo "    Impor konfigurasi dapat dilewati dengan: GENIEACS_SKIP_IMPORT=1"
langkah "Mengimpor konfigurasi ACS-Pro" 100 t_import

echo
echo "ACS-Pro selesai terpasang (100%). Cek status:  systemctl status genieacs-cwmp genieacs-nbi genieacs-fs genieacs-ui"
echo "UI resmi (ACS-Pro) : http://<IP-SERVER>:3000  (admin/admin — GANTI password setelah login pertama)"
echo "Kredensial TR-069 : /opt/genieacs/TR069-CREDENTIALS.txt (root saja)"
echo "Batasi akses UI dari IP admin Anda bila perlu:  ufw allow from <IP-ANDA> to any port 3000 proto tcp"
echo "Log pemasangan    : $LOG_INSTAL"

# ============ Satu-satunya pertanyaan: tawaran panel ============
# Panel modern adalah paket TERPISAH (install-panel.sh). Di sini ia
# hanya DITAWARKAN sekali di akhir. Pertanyaan dibaca dari /dev/tty
# karena installer umumnya dijalankan lewat curl | bash (stdin adalah
# pipa skrip, bukan keyboard). Bila tidak ada terminal — misalnya
# installer dijalankan otomatis oleh skrip lain — pertanyaan dilewati
# dan panel TIDAK dipasang; ACS-Pro di atas tetap terpasang penuh dan
# panel bisa dipasang kapan pun secara manual.
JAWAB=""
printf 'Install panel modern (port 3001) juga sekarang? [y/n] '
{ read -r JAWAB < /dev/tty || JAWAB=""; } 2>/dev/null
case "$JAWAB" in
  y|Y)
    echo "==> Memasang panel modern (progress bar terpisah)..."
    bash "$SCRIPT_DIR/install-panel.sh"
    ;;
  *)
    echo "Panel dilewati. Pasang kapan pun dengan:  curl -fsSL https://raw.githubusercontent.com/suwazed-cmyk/acs-tr069/main/install-panel.sh | sudo bash"
    ;;
esac
