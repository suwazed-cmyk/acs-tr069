#!/usr/bin/env bash
# Membuat PAKET OFFLINE GenieACS di mesin yang MASIH punya internet.
# Hasil: folder genieacs-offline/ berisi GenieACS v1.2.16 siap pasang
# (aplikasi + semua dependensi npm), source code resminya, dan checksum.
# Paket ini membuat VPS baru tetap bisa dipasangi GenieACS walau suatu
# hari repo/npm GenieACS tidak bisa dijangkau lagi.
#
# Jalankan:  bash offline/make-offline-bundle.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

GENIEACS_VERSION="1.2.16"
OUT="${1:-genieacs-offline}"
mkdir -p "$OUT"
cd "$OUT"

echo "==> Mengunduh source code resmi v${GENIEACS_VERSION}"
curl -fsSL -o "genieacs-v${GENIEACS_VERSION}.tar.gz" \
  "https://github.com/genieacs/genieacs/archive/refs/tags/v${GENIEACS_VERSION}.tar.gz"

echo "==> Memasang GenieACS ${GENIEACS_VERSION} ke prefix lokal (aplikasi + dependensi)"
rm -rf prefix
npm install -g --prefix "$PWD/prefix" "genieacs@${GENIEACS_VERSION}"
tar -czf genieacs-prefix.tar.gz prefix
rm -rf prefix

echo "==> Checksum"
sha256sum *.tar.gz > SHA256SUMS
cat SHA256SUMS
echo
echo "Selesai. Simpan folder ini di tempat aman (dan salin ke VPS/media lain)."
echo "Di VPS tujuan (tanpa internet):  bash offline/install-offline.sh <folder-paket-ini>"
