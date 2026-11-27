#!/usr/bin/env node
/*
 * GenieACS Panel — versi Node.js (satu file, TANPA dependensi npm).
 * Berjalan memakai Node yang sama dengan GenieACS; tidak perlu PHP/Apache.
 *
 * Konfigurasi lewat environment (lihat systemd/genieacs-panel.service):
 *   PORT           port panel (default 3001)
 *   NBI_URL        alamat NBI GenieACS (default http://127.0.0.1:7557)
 *   PANEL_PASSWORD kata sandi panel; kosong = tanpa login (hanya aman via jaringan lokal/VPN)
 *   ONLINE_LIMIT   batas detik sejak inform terakhir agar dianggap online (default 900)
 *
 * Mode final: panel hanya MEMBACA dan mengirim task yang kamu klik sendiri
 * (edit parameter manual, refresh, reboot). Tidak ada tombol factory reset.
 */
"use strict";
const http = require("http");
const crypto = require("crypto");
const { URL } = require("url");

const PORT = parseInt(process.env.PORT || "3001", 10);
const NBI_URL = (process.env.NBI_URL || "http://127.0.0.1:7557").replace(/\/$/, "");
const PANEL_PASSWORD = process.env.PANEL_PASSWORD || "";
const ONLINE_LIMIT = parseInt(process.env.ONLINE_LIMIT || "900", 10);
const TOKEN = PANEL_PASSWORD
  ? crypto.createHash("sha256").update(PANEL_PASSWORD + ":genieacs-panel").digest("hex")
  : "";

const DEVICE_PARAMS = [
  "_id", "_lastInform",
  "InternetGatewayDevice.DeviceInfo.Manufacturer",
  "InternetGatewayDevice.DeviceInfo.ModelName",
  "InternetGatewayDevice.DeviceInfo.SoftwareVersion",
  "Device.DeviceInfo.Manufacturer",
  "Device.DeviceInfo.ModelName",
  "Device.DeviceInfo.SoftwareVersion",
  "VirtualParameters.WANIPAddress",
  "VirtualParameters.SSID",
  "VirtualParameters.PPPoEUsername",
];
const TASK_ALLOWLIST = ["setParameterValues", "getParameterValues", "reboot", "factoryReset"];

function nbi(path, method, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(NBI_URL + path);
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: method || "GET",
        headers: data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {} },
      (res) => {
        let buf = "";
        res.on("data", (c) => (buf += c));
        res.on("end", () => {
          let parsed = null;
          try { parsed = JSON.parse(buf); } catch (e) { /* abaikan */ }
          resolve({ status: res.statusCode, json: parsed, raw: buf });
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(15000, () => req.destroy(new Error("NBI timeout")));
    if (data) req.write(data);
    req.end();
  });
}
function val(node) {
  if (node && typeof node === "object" && "_value" in node) return node._value;
  return null;
}
function dig(obj, path) {
  let cur = obj;
  for (const p of path.split(".")) {
    if (cur == null || typeof cur !== "object") return null;
    cur = cur[p];
  }
  return val(cur);
}
function shapeDevice(d) {
  const last = d._lastInform ? Date.parse(d._lastInform) : 0;
  return {
    id: d._id,
    manufacturer: dig(d, "InternetGatewayDevice.DeviceInfo.Manufacturer") || dig(d, "Device.DeviceInfo.Manufacturer") || "",
    model: dig(d, "InternetGatewayDevice.DeviceInfo.ModelName") || dig(d, "Device.DeviceInfo.ModelName") || "",
    software: dig(d, "InternetGatewayDevice.DeviceInfo.SoftwareVersion") || dig(d, "Device.DeviceInfo.SoftwareVersion") || "",
    wanIp: dig(d, "VirtualParameters.WANIPAddress") || "",
    ssid: dig(d, "VirtualParameters.SSID") || "",
    pppoe: dig(d, "VirtualParameters.PPPoEUsername") || "",
    lastInform: d._lastInform || null,
    online: last > 0 && Date.now() - last < ONLINE_LIMIT * 1000,
  };
}
function sendJson(res, code, obj) {
  const s = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(s) });
  res.end(s);
}
function sendHtml(res, code, html) {
  res.writeHead(code, { "Content-Type": "text/html; charset=utf-8", "Content-Length": Buffer.byteLength(html) });
  res.end(html);
}
function readBody(req) {
  return new Promise((resolve) => {
    let buf = "";
    req.on("data", (c) => { buf += c; if (buf.length > 1e6) req.destroy(); });
    req.on("end", () => resolve(buf));
  });
}
function authed(req) {
  if (!PANEL_PASSWORD) return true;
  const cookie = req.headers.cookie || "";
  return cookie.split(";").some((c) => c.trim() === "panel_token=" + TOKEN);
}

const LOGIN_PAGE = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Login - GenieACS Panel</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
form{background:#1e293b;padding:28px;border-radius:14px;width:min(320px,90vw)}input{width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#e2e8f0;margin:10px 0;box-sizing:border-box}
button{width:100%;padding:10px;border:0;border-radius:8px;background:#2563eb;color:#fff;cursor:pointer}.err{color:#f87171;font-size:13px;min-height:16px}</style></head>
<body><form method="post" action="/login"><h3 style="margin:0">GenieACS Panel</h3>
<input type="password" name="password" placeholder="Kata sandi panel" autofocus>
<div class="err">__ERR__</div><button type="submit">Masuk</button></form></body></html>`;

const PAGE = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GenieACS Panel</title>
<style>
:root{
  --bg:#0b1220; --bg2:#0f172a; --card:#111c33; --card2:#16233f; --line:#1f2c47;
  --txt:#e2e8f0; --mut:#8aa0bd; --acc:#38bdf8; --acc2:#818cf8;
  --ok:#34d399; --warn:#fbbf24; --bad:#f87171; --rad:16px;
}
*{box-sizing:border-box} html,body{margin:0;padding:0}
body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;background:linear-gradient(180deg,var(--bg),var(--bg2));color:var(--txt);min-height:100vh}
a{color:var(--acc);text-decoration:none}
.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:14px;padding:14px 22px;background:rgba(11,18,32,.85);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.logo{width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,var(--acc),var(--acc2));display:flex;align-items:center;justify-content:center;font-weight:800;color:#06121f;font-size:18px}
.top h1{font-size:17px;margin:0}.top .sub{color:var(--mut);font-size:12px}
.top .sp{flex:1}
.btn{border:1px solid var(--line);background:var(--card2);color:var(--txt);padding:8px 14px;border-radius:10px;cursor:pointer;font-size:13px}
.btn:hover{border-color:var(--acc)}
.btn.pri{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#06121f;font-weight:700;border:none}
.btn.dgr{background:#3a1620;border-color:#5b2333;color:#fda4af}
.wrap{max-width:1240px;margin:0 auto;padding:22px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:18px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:16px 18px}
.kpi .n{font-size:28px;font-weight:800}.kpi .l{color:var(--mut);font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.kpi .ic{font-size:18px;margin-bottom:6px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:6px 0;overflow:hidden}
.bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:14px 18px}
.bar input,.bar select{background:var(--bg2);border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:9px 12px;font-size:13px}
.bar input{flex:1;min-width:200px}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{padding:11px 14px;text-align:left;border-top:1px solid var(--line);vertical-align:middle}
th{color:var(--mut);font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;border-top:none;background:rgba(255,255,255,.02)}
tr:hover td{background:rgba(56,189,248,.05)}
.dot{display:inline-block;width:9px;height:9px;border-radius:99px;margin-right:7px}
.on{background:var(--ok);box-shadow:0 0 8px var(--ok)} .off{background:var(--bad)}
.mono{font-family:ui-monospace,Consolas,monospace;font-size:12.5px}
.mut{color:var(--mut)} .small{font-size:12px}
.pill{display:inline-block;padding:2px 9px;border-radius:99px;background:var(--card2);border:1px solid var(--line);font-size:11.5px}
.drawer{position:fixed;inset:0;background:rgba(2,6,16,.6);display:none;z-index:40}
.drawer.open{display:block}
.sheet{position:absolute;top:0;right:0;bottom:0;width:min(560px,94vw);background:var(--bg2);border-left:1px solid var(--line);padding:20px;overflow:auto}
.sheet h2{margin:4px 0 2px;font-size:17px}
.f{margin:12px 0}.f label{display:block;color:var(--mut);font-size:12px;margin-bottom:5px}
.f input{width:100%;background:var(--card);border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:9px 12px;font-size:13.5px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.kv{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed var(--line);font-size:13px}
.kv b{font-weight:600;text-align:right;word-break:break-all}
.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:var(--card2);border:1px solid var(--acc);color:var(--txt);padding:10px 18px;border-radius:12px;display:none;z-index:60;font-size:13.5px}
.login{max-width:360px;margin:12vh auto;background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:26px}
.login input{width:100%;background:var(--bg2);border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:11px;margin:10px 0}
@media(max-width:760px){ th:nth-child(5),td:nth-child(5),th:nth-child(6),td:nth-child(6){display:none} .wrap{padding:14px} }
</style>
</head>
<body>
  <div class="top">
    <div class="logo">G</div>
    <div><h1>GenieACS Panel</h1><div class="sub">Mode manual · perubahan hanya dari panel ini</div></div>
    <div class="sp"></div>
    <button class="btn" onclick="loadDevices()">↻ Muat ulang</button>
    <a class="btn" href="#" id="logoutLink" style="display:none" onclick="doLogout(event)">Keluar</a>
  </div>

  <div class="wrap">
    <div class="kpis">
      <div class="kpi"><div class="ic">📡</div><div class="n" id="kTotal">–</div><div class="l">Total ONT</div></div>
      <div class="kpi"><div class="ic">🟢</div><div class="n" id="kOnline">–</div><div class="l">Online</div></div>
      <div class="kpi"><div class="ic">🔴</div><div class="n" id="kOffline">–</div><div class="l">Offline</div></div>
      <div class="kpi"><div class="ic">🏭</div><div class="n" id="kBrand">–</div><div class="l">Merek terdeteksi</div></div>
    </div>

    <div class="card">
      <div class="bar">
        <input id="q" placeholder="Cari serial, model, IP, SSID, user PPPoE…" oninput="render()">
        <select id="fBrand" onchange="render()"><option value="">Semua merek</option></select>
        <select id="fStatus" onchange="render()">
          <option value="">Semua status</option><option value="on">Online</option><option value="off">Offline</option>
        </select>
      </div>
      <div style="overflow:auto">
      <table>
        <thead><tr><th>Status</th><th>Serial / Device ID</th><th>Merek · Model</th><th>IP WAN</th><th>SSID</th><th>PPPoE</th><th>Inform terakhir</th><th></th></tr></thead>
        <tbody id="rows"><tr><td colspan="8" class="mut" style="padding:22px">Memuat…</td></tr></tbody>
      </table>
      </div>
    </div>
    <p class="mut small" style="margin-top:12px">Panel ini hanya membaca & mengubah atas perintah Anda (mode manual). Kolom TR-069 dirapikan otomatis oleh provision <span class="mono">tr069-only</span> di server.</p>
  </div>

  <div class="drawer" id="drawer" onclick="if(event.target===this)closeDrawer()">
    <div class="sheet">
      <button class="btn" style="float:right" onclick="closeDrawer()">✕</button>
      <h2 id="dTitle">Detail ONT</h2>
      <div class="mut small" id="dSub"></div>
      <div id="dKv" style="margin-top:12px"></div>

      <h3 style="margin:20px 0 4px">Ubah manual — WiFi</h3>
      <div class="f"><label>SSID 2.4 GHz</label><input id="eSsid"></div>
      <div class="f"><label>Password WiFi 2.4 GHz</label><input id="eSsidPass"></div>
      <button class="btn pri" onclick="saveWifi()">Simpan WiFi</button>

      <h3 style="margin:22px 0 4px">Ubah manual — PPPoE</h3>
      <div class="f"><label>Username PPPoE</label><input id="ePppUser"></div>
      <div class="f"><label>Password PPPoE</label><input id="ePppPass"></div>
      <button class="btn pri" onclick="savePpp()">Simpan PPPoE</button>

      <h3 style="margin:22px 0 8px">Aksi</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn" onclick="doTask({name:'getParameterValues',parameterNames:['']})">↻ Refresh parameter</button>
        <button class="btn dgr" onclick="if(confirm('Reboot ONT ini?'))doTask({name:'reboot'})">⟳ Reboot ONT</button>
      </div>
      <p class="mut small">Perubahan dikirim sebagai task GenieACS: langsung bila ONT terpanggil (connection request), atau pada inform berikutnya.</p>
    </div>
  </div>
  <div class="toast" id="toast"></div>

<script>window.PANEL_AUTH=__PANEL_AUTH__;
if(window.PANEL_AUTH){var l=document.getElementById('logoutLink'); if(l) l.style.display='';}
async function doLogout(e){e.preventDefault();await fetch('/logout',{method:'POST'});location.reload();}
</script>
<script>
const ONLINE_LIMIT=__ONLINE_LIMIT__;
let DEVICES = [], CUR = null, FLAT = {};

function val(node){ return (node && typeof node==='object' && '_value' in node) ? node._value : undefined; }
function dig(obj, path){ let n = obj; for (const p of path.split('.')){ if (n == null) return undefined; n = n[p]; } return val(n); }
function ago(ts){ if(!ts) return '–'; const s = Math.max(0,(Date.now()-new Date(ts).getTime())/1000|0);
  if (s<60) return s+' dtk lalu'; if (s<3600) return (s/60|0)+' mnt lalu'; if (s<86400) return (s/3600|0)+' jam lalu'; return (s/86400|0)+' hari lalu'; }
function isOn(d){ return d._lastInform && (Date.now()-new Date(d._lastInform).getTime()) < ONLINE_LIMIT*1000; }
function serialOf(d){ const m = String(d._id||'').split('-'); return m.length>2 ? m.slice(2).join('-') : (d._id||''); }
function brandOf(d){ return dig(d,'InternetGatewayDevice.DeviceInfo.Manufacturer') || dig(d,'Device.DeviceInfo.Manufacturer') || '–'; }
function modelOf(d){ return dig(d,'InternetGatewayDevice.DeviceInfo.ModelName') || dig(d,'Device.DeviceInfo.ModelName') || ''; }
function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.style.display='block'; setTimeout(()=>t.style.display='none',3200); }

async function loadDevices(){
  try{
    const r = await fetch('/api/devices'); const data = await r.json();
    if (!Array.isArray(data)) throw new Error(data.error||'Respons tidak valid');
    DEVICES = data;
    const brands = [...new Set(DEVICES.map(brandOf).filter(b=>b&&b!=='–'))].sort();
    const sel = document.getElementById('fBrand');
    sel.innerHTML = '<option value="">Semua merek</option>' + brands.map(b=>\`<option>\${b}</option>\`).join('');
    render();
  }catch(e){ document.getElementById('rows').innerHTML = \`<tr><td colspan="8" style="padding:22px;color:var(--bad)">Gagal memuat: \${e.message}. Pastikan GenieACS NBI jalan di server ini.</td></tr>\`; }
}

function render(){
  const q = document.getElementById('q').value.toLowerCase();
  const fb = document.getElementById('fBrand').value, fs = document.getElementById('fStatus').value;
  let on = 0; const brands = new Set();
  const rows = DEVICES.filter(d=>{
    if (isOn(d)) on++;
    const b = brandOf(d); if (b!=='–') brands.add(b);
    const hay = [d._id, brandOf(d), modelOf(d), dig(d,'WANIPAddress')||'', dig(d,'SSID')||'', dig(d,'PPPoEUsername')||''].join(' ').toLowerCase();
    return (!q || hay.includes(q)) && (!fb || b===fb) && (!fs || (fs==='on')===isOn(d));
  }).map(d=>\`<tr>
    <td><span class="dot \${isOn(d)?'on':'off'}"></span>\${isOn(d)?'Online':'Offline'}</td>
    <td class="mono">\${serialOf(d)}</td>
    <td><b>\${brandOf(d)}</b> <span class="mut">\${modelOf(d)}</span></td>
    <td class="mono">\${dig(d,'WANIPAddress')||'–'}</td>
    <td>\${dig(d,'SSID')||'–'}</td>
    <td class="mono">\${dig(d,'PPPoEUsername')||'–'}</td>
    <td class="mut">\${ago(d._lastInform)}</td>
    <td><button class="btn" onclick="openDevice('\${encodeURIComponent(d._id)}')">Detail</button></td>
  </tr>\`).join('');
  document.getElementById('rows').innerHTML = rows || '<tr><td colspan="8" class="mut" style="padding:22px">Tidak ada device yang cocok.</td></tr>';
  document.getElementById('kTotal').textContent = DEVICES.length;
  document.getElementById('kOnline').textContent = DEVICES.filter(isOn).length;
  document.getElementById('kOffline').textContent = DEVICES.length - DEVICES.filter(isOn).length;
  document.getElementById('kBrand').textContent = brands.size;
}

function flatten(obj, prefix, out){
  for (const k of Object.keys(obj||{})){
    if (k.startsWith('_') && k !== '_value') continue;
    const p = prefix ? prefix + '.' + k : k; const v = obj[k];
    if (v && typeof v === 'object'){ if ('_value' in v) out[p] = v._value; else flatten(v, p, out); }
  }
  return out;
}
function findPath(re){ return Object.keys(FLAT).find(p=>re.test(p)); }

async function openDevice(idEnc){
  const id = decodeURIComponent(idEnc); CUR = id;
  document.getElementById('drawer').classList.add('open');
  document.getElementById('dTitle').textContent = 'Memuat…';
  const r = await fetch('/api/device?id=' + idEnc); const arr = await r.json();
  const d = Array.isArray(arr) ? arr[0] : null;
  if (!d){ document.getElementById('dTitle').textContent = 'Device tidak ditemukan'; return; }
  FLAT = flatten(d, '', {});
  document.getElementById('dTitle').textContent = (brandOf(d)+' '+modelOf(d)).trim() || 'Detail ONT';
  document.getElementById('dSub').textContent = 'SN ' + serialOf(d) + ' · ' + (isOn(d)?'Online':'Offline') + ' · inform ' + ago(d._lastInform);
  const show = [
    ['IP WAN', FLAT['WANIPAddress'] || findVal(/WANPPPConnection\\.\\d+\\.ExternalIPAddress$/)],
    ['PPPoE', FLAT['PPPoEUsername'] || findVal(/WANPPPConnection\\.\\d+\\.Username$/)],
    ['SSID', FLAT['SSID'] || FLAT['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID']],
    ['Firmware', FLAT['InternetGatewayDevice.DeviceInfo.SoftwareVersion'] || FLAT['Device.DeviceInfo.SoftwareVersion']],
    ['Uptime (dtk)', FLAT['InternetGatewayDevice.DeviceInfo.UpTime'] || FLAT['Device.DeviceInfo.UpTime']],
  ];
  document.getElementById('dKv').innerHTML = show.map(([k,v])=>\`<div class="kv"><span class="mut">\${k}</span><b>\${v ?? '–'}</b></div>\`).join('');
  document.getElementById('eSsid').value = FLAT['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID'] || '';
  document.getElementById('eSsidPass').value = '';
  document.getElementById('ePppUser').value = findVal(/WANPPPConnection\\.\\d+\\.Username$/) || '';
  document.getElementById('ePppPass').value = '';
}
function findVal(re){ const p = findPath(re); return p ? FLAT[p] : undefined; }
function closeDrawer(){ document.getElementById('drawer').classList.remove('open'); }

async function doTask(task){
  const r = await fetch('/api/task?id=' + encodeURIComponent(CUR), {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(task)});
  if (r.ok) toast('Task terkirim ke GenieACS ✓'); else toast('Task gagal: HTTP ' + r.status);
}
function setParams(pairs){ return doTask({name:'setParameterValues', parameterValues: pairs}); }
function saveWifi(){
  const ssid = document.getElementById('eSsid').value.trim();
  const pass = document.getElementById('eSsidPass').value;
  const pairs = [['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID', ssid, 'xsd:string']];
  if (pass) pairs.push(['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.KeyPassphrase', pass, 'xsd:string']);
  if (ssid) setParams(pairs);
}
function savePpp(){
  const p = findPath(/WANPPPConnection\\.\\d+\\.Username$/);
  if (!p){ toast('Jalur PPPoE tidak ditemukan di device ini'); return; }
  const base = p.replace(/\\.Username$/, '');
  const pairs = [[base + '.Username', document.getElementById('ePppUser').value.trim(), 'xsd:string']];
  const pw = document.getElementById('ePppPass').value;
  if (pw) pairs.push([base + '.Password', pw, 'xsd:string']);
  setParams(pairs);
}
loadDevices();
setInterval(loadDevices, 60000);
</script>
</body>
</html>`;

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://localhost");
    const path = u.pathname;

    if (path === "/login" && req.method === "POST") {
      const pass = new URLSearchParams(await readBody(req)).get("password") || "";
      if (PANEL_PASSWORD && pass === PANEL_PASSWORD) {
        res.writeHead(302, { "Set-Cookie": "panel_token=" + TOKEN + "; HttpOnly; Path=/; SameSite=Lax", Location: "/" });
        return res.end();
      }
      return sendHtml(res, 401, LOGIN_PAGE.replace("__ERR__", "Kata sandi salah."));
    }
    if (path === "/logout" && req.method === "POST") {
      res.writeHead(200, { "Set-Cookie": "panel_token=; HttpOnly; Path=/; Max-Age=0" });
      return res.end("ok");
    }
    if (!authed(req)) {
      if (path.startsWith("/api/")) return sendJson(res, 401, { error: "Belum login" });
      return sendHtml(res, 200, LOGIN_PAGE.replace("__ERR__", ""));
    }
    if (path === "/" && req.method === "GET") {
      const html = PAGE.replace("__ONLINE_LIMIT__", String(ONLINE_LIMIT))
                       .replace("__PANEL_AUTH__", PANEL_PASSWORD ? "true" : "false");
      return sendHtml(res, 200, html);
    }
    if (path === "/api/devices" && req.method === "GET") {
      const q = "/devices/?query=" + encodeURIComponent(JSON.stringify({})) +
                "&projection=" + encodeURIComponent(DEVICE_PARAMS.join(","));
      const r = await nbi(q, "GET");
      if (!Array.isArray(r.json)) return sendJson(res, 502, { error: "NBI tidak merespons wajar" });
      return sendJson(res, 200, r.json.map(shapeDevice));
    }
    if (path === "/api/device" && req.method === "GET") {
      const id = u.searchParams.get("id") || "";
      const q = "/devices/?query=" + encodeURIComponent(JSON.stringify({ _id: id }));
      const r = await nbi(q, "GET");
      if (!Array.isArray(r.json) || !r.json.length) return sendJson(res, 404, { error: "Device tidak ditemukan" });
      return sendJson(res, 200, r.json);
    }
    if (path === "/api/task" && req.method === "POST") {
      const id = u.searchParams.get("id") || "";
      const input = JSON.parse((await readBody(req)) || "{}");
      if (!TASK_ALLOWLIST.includes(input.name)) return sendJson(res, 400, { error: "Task tidak diizinkan" });
      const task = { name: input.name };
      if (input.name === "setParameterValues") task.parameterValues = input.parameterValues || [];
      if (input.name === "getParameterValues") task.parameterNames = input.parameterNames || [];
      const r = await nbi("/devices/" + encodeURIComponent(id) + "/tasks?connection_request", "POST", task);
      return sendJson(res, r.status === 200 || r.status === 202 ? 200 : 502, r.json || { error: "Task gagal", detail: r.raw });
    }
    return sendJson(res, 404, { error: "Tidak ditemukan" });
  } catch (e) {
    const code = String(req.url || "").startsWith("/api/") ? 502 : 500;
    return sendJson(res, code, { error: "NBI GenieACS tidak terjangkau: " + String((e && e.message) || e) });
  }
}).listen(PORT, () => {
  console.log("GenieACS Panel (Node.js) jalan di port " + PORT + " -> NBI " + NBI_URL);
});
