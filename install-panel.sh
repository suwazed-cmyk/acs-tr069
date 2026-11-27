#!/usr/bin/env bash
# Installer panel — SATU PERINTAH, terpisah dari installer GenieACS:
#   curl -fsSL https://raw.githubusercontent.com/suwazed-cmyk/acs-tr069/main/install-panel.sh | sudo bash
# Prasyarat: GenieACS sudah terpasang dengan install.sh repo ini.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo "")"
if [[ -n "${SRC_DIR}" && -f "${SRC_DIR}/install/install-panel.sh" ]]; then
  exec bash "${SRC_DIR}/install/install-panel.sh"
fi
REPO_URL="https://github.com/suwazed-cmyk/acs-tr069.git"
TARGET="/opt/acs-tr069"
command -v git >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq git >/dev/null; }
if [[ -d "$TARGET/.git" ]]; then git -C "$TARGET" pull --ff-only; else git clone --depth 1 "$REPO_URL" "$TARGET"; fi
exec bash "$TARGET/install/install-panel.sh"
