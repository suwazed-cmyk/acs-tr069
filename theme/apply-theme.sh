#!/usr/bin/env bash
# Terapkan / pulihkan tema modern UI resmi GenieACS (murni tampilan).
#
# GenieACS dipasang dari paket npm (npm install -g genieacs@1.2), jadi
# UI-nya adalah aset jadi di <npm root -g>/genieacs/public/app-*.css.
# Skrip ini menempelkan theme/genieacs-theme.css di akhir berkas itu.
# Idempoten: penanda GENIEACS-THEME-ACS-TR069 dicek dulu; cadangan
# asli disimpan sekali sebagai app-*.css.bak-acs-tr069 di folder yang
# sama. Upgrade/reinstall paket npm menimpa app-*.css — jalankan ulang
# skrip ini setelahnya (install.sh sudah memanggilnya otomatis).
#
# Pakai:   sudo bash theme/apply-theme.sh            (terapkan)
#          sudo bash theme/apply-theme.sh --restore  (pulihkan bawaan)
# Setelah menerapkan/memulihkan: systemctl restart genieacs-ui
# (dan hard-refresh browser sekali: Ctrl+F5, karena nama berkas CSS
# tidak berubah sehingga cache browser bisa menyajikan versi lama).
set -euo pipefail

MARKER="GENIEACS-THEME-ACS-TR069"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
THEME_CSS="$SCRIPT_DIR/genieacs-theme.css"

if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi

PKG_DIR="$(npm root -g)/genieacs"
if [[ ! -d "$PKG_DIR/public" ]]; then
  echo "Paket genieacs tidak ditemukan di $PKG_DIR — tema dilewati."
  exit 1
fi

# Nama berkas CSS memakai hash versi (mis. app-7KDYOBUH.css); ambil
# yang bukan .map dan bukan cadangan.
CSS_FILE=""
for f in "$PKG_DIR"/public/app-*.css; do
  case "$f" in
    *.bak-acs-tr069) continue ;;
    *) CSS_FILE="$f"; break ;;
  esac
done
if [[ -z "$CSS_FILE" || ! -f "$CSS_FILE" ]]; then
  echo "Berkas app-*.css tidak ditemukan di $PKG_DIR/public — tema dilewati."
  exit 1
fi
BACKUP="$CSS_FILE.bak-acs-tr069"

if [[ "${1:-}" == "--restore" ]]; then
  if [[ -f "$BACKUP" ]]; then
    cp "$BACKUP" "$CSS_FILE"
    echo "Tema dipulihkan ke bawaan GenieACS: $CSS_FILE"
    echo "Jangan lupa: systemctl restart genieacs-ui"
  else
    echo "Tidak ada cadangan ($BACKUP) — tidak ada yang dipulihkan."
  fi
  exit 0
fi

[[ -f "$BACKUP" ]] || cp "$CSS_FILE" "$BACKUP"
if grep -q "$MARKER" "$CSS_FILE"; then
  # Tema versi lama sudah menempel: potong blok tema lama (blok mulai
  # satu baris di atas penanda, yaitu baris pembuka komentarnya) lalu
  # tempel versi terbaru dari repo. Dengan ini skrip aman dijalankan
  # ulang setiap ada pembaruan tema — tidak perlu --restore dulu.
  marker_line="$(grep -n -m1 "$MARKER" "$CSS_FILE" | cut -d: -f1)"
  head -n $((marker_line - 2)) "$CSS_FILE" > "$CSS_FILE.tmp"
  mv "$CSS_FILE.tmp" "$CSS_FILE"
  cat "$THEME_CSS" >> "$CSS_FILE"
  echo "Tema modern diperbarui: $CSS_FILE"
  echo "Jangan lupa: systemctl restart genieacs-ui (lalu Ctrl+F5 di browser)"
  exit 0
fi
cat "$THEME_CSS" >> "$CSS_FILE"
echo "Tema modern terpasang: $CSS_FILE"
echo "Cadangan bawaan: $BACKUP"
echo "Jangan lupa: systemctl restart genieacs-ui (lalu Ctrl+F5 di browser)"
