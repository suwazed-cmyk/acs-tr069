#!/usr/bin/env bash
# ============================================================
#  acs-tr069 — Installer SATU PERINTAH dengan progress bar 0-100%.
#
#  Jalankan di VPS Ubuntu 22.04/24.04 atau Debian 12 (sebagai root):
#
#    curl -fsSL https://raw.githubusercontent.com/suwazed-cmyk/acs-tr069/main/install.sh | sudo bash
#
#  Yang terjadi setelah perintah itu (semua otomatis, tanpa
#  pertanyaan apa pun):
#    1. Repo ini di-clone ke /opt/acs-tr069
#    2. Node.js 20 + MongoDB 7.0 + GenieACS terpasang & jalan (systemd)
#    3. Mode final ter-import: provision tr069-only + preset bootstrap +
#       readonly-refresh + 3 virtual parameter; kredensial TR-069 bawaan
#       admin/admin, disimpan di /opt/genieacs/TR069-CREDENTIALS.txt
#       (ganti setelah instalasi — lihat docs/08)
#    4. Kolom & filter UI resmi GenieACS terrapikan (kustomisasi ui.* aman)
#  Repo ini berhenti di instalasi GenieACS + konfigurasi mode final;
#  panel dikembangkan sebagai proyek terpisah di luar repo ini.
# ============================================================
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo "")"
if [[ -n "${SRC_DIR}" && -f "${SRC_DIR}/install/install.sh" ]]; then
  # Dijalankan dari dalam clone repo — pakai file lokal.
  exec bash "${SRC_DIR}/install/install.sh"
fi

# Dijalankan lewat curl | bash — clone dulu.
REPO_URL="https://github.com/suwazed-cmyk/acs-tr069.git"
TARGET="/opt/acs-tr069"
command -v git >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq git >/dev/null; }
if [[ -d "$TARGET/.git" ]]; then
  git -C "$TARGET" pull --ff-only
else
  git clone --depth 1 "$REPO_URL" "$TARGET"
fi
exec bash "$TARGET/install/install.sh"
