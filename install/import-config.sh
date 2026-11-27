#!/usr/bin/env bash
# Import konfigurasi mode final ke Genieacs + siapkan kredensial TR-069.
# Dipanggil otomatis oleh install.sh; bisa juga dijalankan sendiri:
#   sudo bash install/import-config.sh
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo "Jalankan sebagai root (sudo)."; exit 1; fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRED_FILE="/opt/genieacs/TR069-CREDENTIALS.txt"

# Pakai kredensial yang sudah ada bila import pernah dijalankan (jangan mengacak ulang —
# kredensial baru akan membuat ONT yang sudah rapi berhenti cocok).
if [[ -f "$CRED_FILE" ]]; then
  # shellcheck disable=SC1090
  source <(grep -E '^(ACS_USER|ACS_PASS|CR_USER|CR_PASS|INFORM_INTERVAL)=' "$CRED_FILE" | sed 's/^/export /')
else
  # Bawaan awal admin/admin (keputusan operator: memudahkan pemasangan
  # pertama; GANTI setelah instalasi — edit file ini lalu jalankan ulang
  # import, atau edit provision tr069-only di Admin -> Provisions).
  export ACS_USER="admin"
  export ACS_PASS="admin"
  export CR_USER="admin"
  export CR_PASS="admin"
  export INFORM_INTERVAL="300"
  mkdir -p /opt/genieacs
  cat > "$CRED_FILE" <<EOF
# Kredensial TR-069 hasil import otomatis — SIMPAN FILE INI, jangan dibagikan.
# Bawaan awal admin/admin: GANTI dengan nilai Anda sendiri setelah instalasi.
# Nilai inilah yang terisi ke kolom TR-069 ONT oleh provision tr069-only.
ACS_USER=$ACS_USER
ACS_PASS=$ACS_PASS
CR_USER=$CR_USER
CR_PASS=$CR_PASS
INFORM_INTERVAL=$INFORM_INTERVAL
EOF
  chmod 600 "$CRED_FILE"
fi

export GENIEACS_IMPORT_ACS_USER="$ACS_USER"
export GENIEACS_IMPORT_ACS_PASS="$ACS_PASS"
export GENIEACS_IMPORT_CR_USER="$CR_USER"
export GENIEACS_IMPORT_CR_PASS="$CR_PASS"
export GENIEACS_IMPORT_INTERVAL="${INFORM_INTERVAL:-300}"

node "$SCRIPT_DIR/import-config.js"

for s in cwmp nbi fs ui; do systemctl restart genieacs-$s || true; done
echo
echo "Kredensial TR-069 tersimpan di $CRED_FILE (root saja):"
echo "  ACS user/pass : $ACS_USER / $ACS_PASS"
echo "  ConnReq user/pass : $CR_USER / $CR_PASS"
