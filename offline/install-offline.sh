#!/usr/bin/env bash
# Memasang GenieACS dari PAKET OFFLINE (hasil make-offline-bundle.sh).
# Syarat di VPS tujuan: Node.js 20 & MongoDB sudah terpasang (keduanya
# bukan bagian paket ini), user "genieacs" & /opt/genieacs sudah ada
# (dibuat installer utama), dan 4 unit systemd GenieACS sudah terpasang.
#
# Jalankan sebagai root:  sudo bash offline/install-offline.sh <folder-paket>
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi
BUNDLE="${1:?Sebutkan folder paket offline, mis. /opt/genieacs-offline}"

cd "$BUNDLE"
sha256sum -c SHA256SUMS

echo "==> Mengekstrak GenieACS (aplikasi + dependensi) ke /usr/local"
tar -xzf genieacs-prefix.tar.gz -C /usr/local --strip-components=0
# prefix di dalam paket bernama "prefix" -> pindahkan isinya ke /usr/local
cp -a prefix/bin/. /usr/local/bin/ 2>/dev/null || true
mkdir -p /usr/local/lib/node_modules
cp -a prefix/lib/node_modules/. /usr/local/lib/node_modules/
rm -rf prefix
ln -sf /usr/local/lib/node_modules/genieacs/bin/genieacs-cwmp /usr/local/bin/genieacs-cwmp
ln -sf /usr/local/lib/node_modules/genieacs/bin/genieacs-nbi /usr/local/bin/genieacs-nbi
ln -sf /usr/local/lib/node_modules/genieacs/bin/genieacs-fs /usr/local/bin/genieacs-fs
ln -sf /usr/local/lib/node_modules/genieacs/bin/genieacs-ui /usr/local/bin/genieacs-ui

systemctl daemon-reload
for s in cwmp nbi fs ui; do systemctl enable --now genieacs-$s; done
echo "Selesai. GenieACS dari paket offline aktif. Lanjutkan dengan importer konfigurasi:"
echo "  bash install/import-config.sh   (dari repo acs-tr069)"
