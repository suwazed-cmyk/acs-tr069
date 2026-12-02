#!/usr/bin/env bash
# =====================================================================
#  Patch IP virtual (NETMAP) untuk GenieACS 1.2.13 - 1.2.16
#
#  Masalah yang diselesaikan: ONT di belakang MikroTik dengan NETMAP
#  melapor (Inform) dengan IP virtual, tetapi ConnectionRequestURL yang
#  dikirim ONT berisi IP aslinya. GenieACS asli memakai URL itu untuk
#  Summon, sehingga Summon gagal (IP asli tidak terjangkau / kembar di
#  banyak lokasi). Patch ini mengganti host di URL tersebut dengan IP
#  pengirim Inform, hanya untuk IP pengirim di rentang yang diizinkan.
#
#  Patch SELALU terpasang oleh install.sh, tetapi NONAKTIF bila
#  GENIEACS_CR_USE_REMOTE_ADDRESS kosong: perilakunya sama persis dengan
#  GenieACS asli.
#
#  Pemakaian (root):
#    bash tools/virtual-ip.sh status                 cek patch & rentang
#    bash tools/virtual-ip.sh set 10.20.0.0/16       aktifkan untuk rentang ini
#    bash tools/virtual-ip.sh set 10.20.0.0/20,172.16.0.0/16
#    bash tools/virtual-ip.sh off                    nonaktifkan (patch tetap terpasang)
#    bash tools/virtual-ip.sh build                  bangun & pasang patch (dipanggil install.sh)
#    bash tools/virtual-ip.sh rollback               kembali ke GenieACS asli dari npm
#
#  Panel Gerbangku mengisi rentang ini sendiri mengikuti IP virtual
#  router, jadi tidak perlu diatur manual bila ACS TR-069 dipasang dari
#  menu Aplikasi di panel.
# =====================================================================
set -euo pipefail

ENV_FILE=/opt/genieacs/genieacs.env
SRC_DIR=/opt/genieacs-src
APP_DIR=/opt/genieacs-app
SERVICES="cwmp nbi fs ui"
KEY=GENIEACS_CR_USE_REMOTE_ADDRESS

ok()   { echo "[OK] $*"; }
fail() { echo "[GAGAL] $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Jalankan sebagai root (sudo)."
[[ -f "$ENV_FILE" ]] || fail "$ENV_FILE tidak ada. Pasang ACS TR-069 dulu (install.sh)."

npm_genie_version() {
  local f
  for f in /usr/lib/node_modules/genieacs/package.json /usr/local/lib/node_modules/genieacs/package.json; do
    [[ -f "$f" ]] && { grep -oP '"version":\s*"\K[0-9.]+' "$f" | head -1; return 0; }
  done
  return 0  # paket npm tidak ditemukan: build memakai v1.2.16
}
patched() { grep -q "^ExecStart=.*${APP_DIR}/" /etc/systemd/system/genieacs-cwmp.service 2>/dev/null; }
cur_value() { grep -E "^${KEY}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true; }

set_env() { # $1 nilai (kosong = hapus baris)
  sed -i "/^${KEY}=/d" "$ENV_FILE"
  [[ -n "$1" ]] && echo "${KEY}=$1" >> "$ENV_FILE"
  return 0
}

restart_services() { # $@ daftar layanan
  systemctl daemon-reload
  local s
  for s in "$@"; do systemctl restart "genieacs-$s"; done
  sleep 2
  for s in "$@"; do
    systemctl is-active --quiet "genieacs-$s" && ok "genieacs-$s berjalan" || echo "[GAGAL] genieacs-$s tidak berjalan: journalctl -u genieacs-$s -n 50"
  done
}

# Nilai: daftar CIDR / IP dipisah koma, atau "all". Hanya karakter aman.
valid_value() {
  [[ "$1" == "all" ]] && return 0
  [[ "$1" =~ ^[0-9a-fA-F:.,/]+$ ]]
}

do_status() {
  if patched; then echo "Patch IP virtual : terpasang (${APP_DIR})"; else echo "Patch IP virtual : belum terpasang (GenieACS asli)"; fi
  local v; v="$(cur_value)"
  if [[ -n "$v" ]]; then echo "Rentang          : $v (AKTIF)"; else echo "Rentang          : kosong (NONAKTIF, perilaku GenieACS asli)"; fi
  local s
  for s in $SERVICES; do echo "genieacs-$s : $(systemctl is-active "genieacs-$s" 2>/dev/null || true)"; done
}

do_set() {
  local v="${1:-}"
  [[ -n "$v" ]] || fail "Isi rentang. Contoh: bash tools/virtual-ip.sh set 10.20.0.0/16"
  valid_value "$v" || fail "Rentang tidak valid: $v"
  patched || echo "PERINGATAN: patch belum terpasang; jalankan dulu: bash tools/virtual-ip.sh build"
  set_env "$v"
  restart_services cwmp
  ok "${KEY}=$v. Summon memakai IP virtual setelah ONT Inform sekali."
}

do_off() {
  set_env ""
  restart_services cwmp
  ok "Patch IP virtual dinonaktifkan (perilaku GenieACS asli)."
}

do_rollback() {
  local s bin
  for s in $SERVICES; do command -v "genieacs-$s" >/dev/null || fail "Biner genieacs-$s dari npm tidak ditemukan; pasang dulu: npm install -g genieacs@1.2 (patch dibiarkan terpasang)."; done
  for s in $SERVICES; do
    bin="$(command -v "genieacs-$s" || true)"
    [[ -n "$bin" ]] || fail "Biner genieacs-$s dari npm tidak ditemukan; pasang dulu: npm install -g genieacs@1.2 (patch dibiarkan terpasang)."
    sed -i "s#^ExecStart=.*#ExecStart=${bin}#" "/etc/systemd/system/genieacs-$s.service"
  done
  restart_services $SERVICES
  ok "Kembali ke GenieACS asli (npm). Rentang di ${ENV_FILE} dibiarkan, tidak berpengaruh."
}

do_build() {
  local node tag
  node="$(command -v node || true)"
  [[ -n "$node" ]] || fail "Node.js tidak ditemukan."
  command -v git >/dev/null && command -v python3 >/dev/null || apt-get install -y -q git python3
  tag="v$(npm_genie_version)"
  case "$tag" in v1.2.13|v1.2.14|v1.2.15|v1.2.16) ;; *) tag="v1.2.16" ;; esac
  tag="${GENIE_TAG:-$tag}"

  echo "== Ambil source GenieACS ${tag} =="
  rm -rf "$SRC_DIR"
  git clone -q --depth 1 --branch "$tag" https://github.com/genieacs/genieacs.git "$SRC_DIR"

  echo "== Tulis patch =="
  cat > "$SRC_DIR/lib/virtual-ip.ts" <<'TSEOF'
// Patch IP virtual (NETMAP) untuk GenieACS
// Mengganti host pada ManagementServer.ConnectionRequestURL dengan IP pengirim
// Inform/GPV (IP virtual hasil NETMAP MikroTik), supaya Summon menuju IP virtual.
//
// Diaktifkan lewat /opt/genieacs/genieacs.env:
//   GENIEACS_CR_USE_REMOTE_ADDRESS=10.20.0.0/16                (hanya IP pengirim di rentang ini)
//   GENIEACS_CR_USE_REMOTE_ADDRESS=10.20.0.0/20,172.16.0.0/16
//   GENIEACS_CR_USE_REMOTE_ADDRESS=all                         (semua perangkat)
// Kosong / tidak diisi = nonaktif (perilaku GenieACS asli).

import { IncomingMessage } from "node:http";
import { parseCIDR, parse, IPv4, IPv6 } from "ipaddr.js";
import { getRequestOrigin } from "./forwarded.ts";

const SETTING = (process.env["GENIEACS_CR_USE_REMOTE_ADDRESS"] || "").trim();
const ALL = ["all", "true", "1", "yes"].includes(SETTING.toLowerCase());
const CIDRS: [IPv4 | IPv6, number][] = [];

if (!ALL && SETTING) {
  for (const s of SETTING.split(",").map((x) => x.trim())) {
    if (!s) continue;
    try {
      CIDRS.push(parseCIDR(s));
    } catch (err) {
      try {
        const ip = parse(s);
        CIDRS.push([ip, ip.toByteArray().length * 8]);
      } catch (err2) {
        // nilai tidak valid diabaikan
      }
    }
  }
}

const ENABLED = ALL || CIDRS.length > 0;
const SUFFIX = ".ManagementServer.ConnectionRequestURL";

function normalize(addr: string): string {
  if (!addr) return "";
  if (addr.startsWith("::ffff:")) return addr.slice(7);
  return addr;
}

function allowed(addr: string): boolean {
  if (ALL) return true;
  try {
    let ip = parse(addr);
    if (ip.kind() === "ipv6" && (ip as IPv6).isIPv4MappedAddress())
      ip = (ip as IPv6).toIPv4Address();
    return CIDRS.some((c) => ip.kind() === c[0].kind() && ip.match(c));
  } catch (err) {
    return false;
  }
}

export function rewriteConnectionRequestUrl(
  httpRequest: IncomingMessage,
  path: string,
  value: unknown,
): unknown {
  if (!ENABLED || typeof value !== "string" || !path.endsWith(SUFFIX))
    return value;
  if (!httpRequest) return value;

  const remote = normalize(getRequestOrigin(httpRequest).remoteAddress);
  if (!remote || !allowed(remote)) return value;

  const host = remote.includes(":") ? `[${remote}]` : remote;
  return value.replace(
    /^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/(?:[^@/?#]*@)?)(\[[^\]]*\]|[^:/?#]*)/,
    `$1${host}`,
  );
}
TSEOF

  python3 - "$SRC_DIR/lib/session.ts" <<'PYEOF'
import sys
f = sys.argv[1]
s = open(f, encoding="utf-8").read()
if "rewriteConnectionRequestUrl" in s:
    print("session.ts sudah di-patch")
    sys.exit(0)
imp = 'import { getRequestOrigin } from "./forwarded.ts";\n'
assert imp in s, "import getRequestOrigin tidak ditemukan"
s = s.replace(imp, imp + 'import { rewriteConnectionRequestUrl } from "./virtual-ip.ts";\n', 1)
old_inform = """  for (const p of rpcReq.parameterList) {
    const path = p[0];
    params.push([
      path,
      timestamp,
      {
        object: [timestamp, 0],
        value: [timestamp, p.slice(1) as [string | number | boolean, string]],
      },
    ]);
  }"""
new_inform = """  for (const p of rpcReq.parameterList) {
    const path = p[0];
    const v = rewriteConnectionRequestUrl(
      sessionContext.httpRequest,
      path.toString(),
      p[1],
    ) as string | number | boolean;
    params.push([
      path,
      timestamp,
      {
        object: [timestamp, 0],
        value: [timestamp, [v, p[2]] as [string | number | boolean, string]],
      },
    ]);
  }"""
assert s.count(old_inform) == 1, "blok Inform tidak cocok"
s = s.replace(old_inform, new_inform)
old_gpv = """    for (const [path, value, type] of rpcRes.parameterList) {
      if (!requested.delete(path.toString())) {"""
new_gpv = """    for (const [path, _value, type] of rpcRes.parameterList) {
      const value = rewriteConnectionRequestUrl(
        sessionContext.httpRequest,
        path.toString(),
        _value,
      ) as typeof _value;
      if (!requested.delete(path.toString())) {"""
assert s.count(old_gpv) == 1, "blok GetParameterValues tidak cocok"
s = s.replace(old_gpv, new_gpv)
open(f, "w", encoding="utf-8").write(s)
print("session.ts berhasil di-patch")
PYEOF

  echo "== Build GenieACS (beberapa menit) =="
  ( cd "$SRC_DIR" && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent )
  grep -q "$KEY" "$SRC_DIR/dist/bin/genieacs-cwmp" || fail "Patch tidak masuk ke hasil build."

  echo "== Pasang ke ${APP_DIR} =="
  rm -rf "${APP_DIR}.new"
  cp -r "$SRC_DIR/dist" "${APP_DIR}.new"
  ( cd "${APP_DIR}.new" && npm ci --omit=dev --no-audit --no-fund --loglevel=error )
  rm -rf "$APP_DIR"
  mv "${APP_DIR}.new" "$APP_DIR"
  rm -rf "$SRC_DIR"

  local s
  for s in $SERVICES; do
    sed -i "s#^ExecStart=.*#ExecStart=${node} ${APP_DIR}/bin/genieacs-$s#" "/etc/systemd/system/genieacs-$s.service"
  done
  restart_services $SERVICES
  if [[ -n "$(cur_value)" ]]; then ok "Patch terpasang, rentang aktif: $(cur_value)"; else ok "Patch terpasang (nonaktif sampai rentang diisi: bash tools/virtual-ip.sh set <rentang>)"; fi
}

case "${1:-status}" in
  status)   do_status ;;
  set)      do_set "${2:-}" ;;
  off)      do_off ;;
  build)    do_build ;;
  rollback) do_rollback ;;
  *) echo "Pemakaian: $0 [status|set <rentang>|off|build|rollback]"; exit 1 ;;
esac
