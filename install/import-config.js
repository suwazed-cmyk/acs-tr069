#!/usr/bin/env node
// Importer otomatis konfigurasi GenieACS (mode final: teknisi isi URL saja).
// Membaca provisions/, virtual-parameters/ dari repo ini dan menuliskannya
// langsung ke MongoDB GenieACS (database "genieacs"), lalu membuat presetnya.
// Idempotent: aman dijalankan berulang kali (upsert), TIDAK menghapus
// provision/preset lain yang mungkin sudah Anda buat sendiri.
//
// Kredensial TR-069 dibaca dari environment:
//   GENIEACS_IMPORT_ACS_USER, GENIEACS_IMPORT_ACS_PASS,
//   GENIEACS_IMPORT_CR_USER,  GENIEACS_IMPORT_CR_PASS,
//   GENIEACS_IMPORT_INTERVAL  (default 300)
// (import-config.sh yang mengisi env ini dengan nilai acak aman.)
//
// Menjalankan:  node install/import-config.js   (setelah MongoDB & GenieACS terinstal)
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const MONGO_URL = process.env.GENIEACS_MONGO_URL || "mongodb://127.0.0.1:27017/genieacs";

function loadMongoDriver() {
  const candidates = [];
  try { candidates.push(path.join(execSync("npm root -g").toString().trim(), "genieacs", "node_modules", "mongodb")); } catch (e) {}
  candidates.push("mongodb");
  for (const c of candidates) { try { return require(c); } catch (e) {} }
  // Terakhir: pasang driver sekali di folder sementara
  const tmp = "/tmp/genieacs-importer";
  execSync(`mkdir -p ${tmp} && cd ${tmp} && npm init -y >/dev/null 2>&1 && npm install --silent mongodb@6`, { stdio: "inherit" });
  return require(path.join(tmp, "node_modules", "mongodb"));
}

function readProvision(file, replacements) {
  let s = fs.readFileSync(path.join(ROOT, "provisions", file), "utf8");
  for (const [from, to] of Object.entries(replacements)) s = s.split(from).join(to);
  return s;
}

async function main() {
  const ACS_USER = process.env.GENIEACS_IMPORT_ACS_USER || "admin";
  const ACS_PASS = process.env.GENIEACS_IMPORT_ACS_PASS || "admin";
  const CR_USER  = process.env.GENIEACS_IMPORT_CR_USER  || "admin";
  const CR_PASS  = process.env.GENIEACS_IMPORT_CR_PASS  || "admin";
  const INTERVAL = parseInt(process.env.GENIEACS_IMPORT_INTERVAL || "300", 10);

  const { MongoClient } = loadMongoDriver();
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  const db = client.db();

  const repl = {
    '"acsuser"': JSON.stringify(ACS_USER),
    '"GANTI_PASSWORD_ACS"': JSON.stringify(ACS_PASS),
    '"GANTI_PASSWORD_CR"': JSON.stringify(CR_PASS),
    "const INFORM_INTERVAL = 300;": `const INFORM_INTERVAL = ${INTERVAL};`,
  };
  // CR_USER di file adalah "acs" — hanya diganti bila env meminta lain
  if (CR_USER !== "acs") repl['"acs";'] = JSON.stringify(CR_USER) + ";";

  const provisions = [
    { _id: "tr069-only",       script: readProvision("tr069-only.js", repl) },
    { _id: "tr069-only-tr181", script: readProvision("tr069-only-tr181.js", repl) },
    { _id: "readonly-refresh", script: fs.readFileSync(path.join(ROOT, "provisions", "readonly-refresh.js"), "utf8") },
    { _id: "enforce-inform",   script: readProvision("enforce-inform.js", repl) },
  ];
  for (const p of provisions)
    await db.collection("provisions").replaceOne({ _id: p._id }, p, { upsert: true });
  console.log(`provisions terpasang: ${provisions.map(p => p._id).join(", ")}`);

  const vpMap = { "pppoe-username.js": "PPPoEUsername", "wan-ip-address.js": "WANIPAddress", "ssid.js": "SSID", "rx-category.js": "RXCategory" };
  for (const [file, name] of Object.entries(vpMap)) {
    const script = fs.readFileSync(path.join(ROOT, "virtual-parameters", file), "utf8");
    await db.collection("virtualParameters").replaceOne({ _id: name }, { _id: name, script }, { upsert: true });
  }
  console.log(`virtualParameters terpasang: ${Object.values(vpMap).join(", ")}`);

  const presets = [
    { _id: "tr069-bootstrap", weight: 0,  channel: "tr069-bootstrap",
      events: { "0 BOOTSTRAP": true }, precondition: "",
      configurations: [{ type: "provision", name: "tr069-only", args: null }] },
    { _id: "readonly", weight: 10, channel: "readonly",
      events: {}, precondition: "",
      configurations: [{ type: "provision", name: "readonly-refresh", args: null },
                       { type: "provision", name: "enforce-inform", args: null }] },
  ];
  for (const p of presets)
    await db.collection("presets").replaceOne({ _id: p._id }, p, { upsert: true });
  console.log(`presets terpasang: ${presets.map(p => p._id).join(", ")}`);
  console.log("Catatan: provision tr069-only-tr181 terpasang TANPA preset (agar tidak jalan di ONT TR-098). Bila Anda punya ONT TR-181, buat preset bootstrap untuknya manual di UI — lihat presets/presets-mode-manual.md.");

  // --- Konfigurasi UI RESMI berbasis GACS (safrinnetwork) TANPA autoconfig ---
  // Seluruh entri config (ui.index/ui.filters/ui.device/ui.overview + cwmp)
  // diambil dari paket GACS yang sudah teruji lapangan, disimpan sebagai
  // install/gacs-config.json. Provision & preset GACS TIDAK dipakai sama
  // sekali (di sanalah autoconfig mereka berada) — yang dipakai di repo ini
  // tetap tr069-only (bootstrap, TR-069 saja) + readonly-refresh.
  const gacsConfig = JSON.parse(fs.readFileSync(path.join(ROOT, "install", "gacs-config.json"), "utf8"));
  // Aturan otomatis jendela status Online: jendela di sisi ACS HARUS lebih
  // besar dari interval inform di sisi ONT, kalau tidak ONT sehat tampil
  // Offline bergiliran (paket GACS asli memakai jendela 220 dtk untuk
  // interval 200 dtk mereka). Di sini jendela dihitung dari INTERVAL yang
  // sama dengan yang disuntikkan ke provision: 2x interval + 60 dtk, jadi
  // mengubah interval di satu tempat (env GENIEACS_IMPORT_INTERVAL)
  // menyesuaikan kedua sisi sekaligus dan keduanya tidak bisa lagi selisih.
  const ONLINE_WINDOW = INTERVAL * 2 + 60;
  for (const c of gacsConfig) {
    if (c._id === "cwmp.deviceOnlineThreshold")
      c.value = String(ONLINE_WINDOW * 1000);
    else if (c._id === "ui.overview.charts.online.slices.1_onlineNow.filter")
      c.value = `Events.Inform > NOW() - ${ONLINE_WINDOW} * 1000`;
    else if (c._id === "ui.overview.charts.online.slices.2_past5m.filter")
      // Irisan kedua chart 'online' kini irisan penutup "Offline" polos
      // (kategori "Offline < 24 Jam" dihilangkan atas permintaan user
      // 2026-11-28): komplemen persis irisan Online di atas.
      c.value = `Events.Inform < NOW() - ${ONLINE_WINDOW} * 1000`;
    // Kolom "Mac" GACS menunjuk langsung MAC WANPPPConnection.1 milik
    // WANConnectionDevice.1 — di armada ini layanan bridge yang MAC-nya
    // dilaporkan 00:00:00:00:00:00 oleh firmware FiberHome, sehingga
    // kolom berisi MAC nol/kosong. Arahkan ke VP PonMac versi perbaikan
    // (validasi format + tolak MAC nol + sumber DeviceInfo.MACAddress).
    else if (c._id === "ui.index.13.parameter")
      c.value = "VirtualParameters.PonMac";
  }
  console.log(`jendela status Online otomatis: ${ONLINE_WINDOW} dtk (2x interval inform ${INTERVAL} dtk + 60)`);
  // Indikator titik berkategori (overview-dot) pada kolom RX (slot 7,
  // chart 'PON Power') dan Temp (slot 8, chart 'temp') dihilangkan atas
  // permintaan user (2026-11-28): daftar perangkat cukup menampilkan
  // angka RX/Temp polos, tanpa klasifikasi normal/baik/buruk. Entri
  // komponennya disaring dari daftar upsert DAN dihapus dari database —
  // upsert saja tidak menghilangkan entri yang sudah terlanjur terpasang
  // di instalasi berjalan. Titik status Online (ui.index.2) dan chart
  // di halaman Overview tidak ikut diubah.
  const DOT_DIHAPUS = ["ui.index.7.components.1.", "ui.index.8.components.1."];
  for (let i = gacsConfig.length - 1; i >= 0; i--)
    if (DOT_DIHAPUS.some(p => gacsConfig[i]._id.startsWith(p)))
      gacsConfig.splice(i, 1);
  // Sisa config tulisan tangan pra-GACS (importer sebelum commit 70f34c2,
  // 27 Nov) yang TIDAK ADA di set GACS sehingga tidak pernah tertimpa
  // saat pindah basis — inilah penyebab kolom Status menampilkan tipe/
  // merek ONT (ui.index.2.parameter = DeviceID.ProductClass warisan;
  // didiagnosis 2026-11-28). Sisa yang berada di ui.index.* kini
  // ditangani pembangunan ulang kolom di bawah (seluruh ui.index.*
  // dihapus dari database lalu ditulis ulang dari set final), jadi
  // daftar ini hanya menyisakan doc sisa di luar ui.index.
  const SISA_CONFIG_LAMA = [
    "ui.filters.0.parameter",       // DeviceID.SerialNumber — filter 0 GACS: Tag
  ];
  // --- Desain ulang halaman Overview (disetujui user 2026-11-28) ---
  // Bawaan GACS: 6 chart berwarna neon dengan label campur Inggris-
  // Indonesia, dan chart Optical RX-nya rusak (rentang irisan tengah
  // >= -20 DAN <= -23 mustahil terisi; label Baik/Buruk terbalik).
  // Diganti menjadi 3 chart berlabel Indonesia dengan palet tenang:
  // Status Perangkat, Merek Perangkat, Registrasi Perangkat. Chart
  // 'PON Power', 'temp', dan 'Access Type' dihapus beserta irisan dan
  // referensi grupnya; filter irisan Online/Offline TIDAK diubah di
  // sini (tetap dikelola aturan jendela otomatis di atas).
  const UBAH_OVERVIEW = {
    "ui.overview.charts.online.label": "\"Status Perangkat\"",
    "ui.overview.charts.online.slices.1_onlineNow.color": "\"#10B981\"",
    "ui.overview.charts.online.slices.2_past5m.label": "\"Offline\"",
    "ui.overview.charts.online.slices.2_past5m.color": "\"#EF4444\"",
    "ui.overview.charts.ont-type.label": "\"Merek Perangkat\"",
    // Enam chart dalam DUA grup (dua baris, tiga chart per baris —
    // mengikuti gambar referensi user 2026-11-28): grup 1_status =
    // online + pon + rxchart, grup 2_register = ont-type + devreg +
    // suhu. Chart pon/rxchart/suhu adalah chart BARU versi repo ini
    // (pengganti 'Access Type'/'PON Power'/'temp' GACS yang dibuang —
    // khusus Optical RX, filter GACS rusak: rentang irisan tengah
    // mustahil terisi dan labelnya terbalik, jadi dibuat ulang).
    "ui.overview.groups.1_status.charts.1": "'pon'",
    "ui.overview.groups.1_status.charts.2": "'rxchart'",
    "ui.overview.groups.2_register.charts.2": "'suhu'",
    // Judul halaman Overview mengikuti referensi modern user.
    "ui.overview.groups.1_status.label": "\"Network Overview\"",
    "ui.overview.charts.devreg.label": "\"Registrasi Perangkat\"",
    "ui.overview.charts.devreg.slices.2_hariini.label": "'Hari Ini'",
    "ui.overview.charts.devreg.slices.2_hariini.color": "\"#2563EB\"",
    "ui.overview.charts.devreg.slices.3_minggu.label": "'7 Hari Terakhir'",
    "ui.overview.charts.devreg.slices.3_minggu.color": "\"#38BDF8\"",
    "ui.overview.charts.devreg.slices.4_bulan.label": "'30 Hari Terakhir'",
    "ui.overview.charts.devreg.slices.4_bulan.color": "\"#94A3B8\"",
  };
  for (const c of gacsConfig)
    if (Object.prototype.hasOwnProperty.call(UBAH_OVERVIEW, c._id))
      c.value = UBAH_OVERVIEW[c._id];
  const HAPUS_OVERVIEW_PREFIX = [
    "ui.overview.charts.PON Power.", "ui.overview.charts.temp.",
    "ui.overview.charts.Access Type.",
    "ui.overview.charts.online.slices.4_past24h.",
    "ui.overview.charts.online.slices.5_past3d.",
    "ui.overview.charts.online.slices.6_past7d.",
    "ui.overview.charts.online.slices.7_past30d.",
    "ui.overview.charts.ont-type.slices.3_Xpon.",
    "ui.overview.charts.ont-type.slices.4_TOTO.",
    "ui.overview.charts.ont-type.slices.6_Mikrotik.",
    // Irisan Merek versi penomoran lama (GACS maupun susunan
    // 2026-11-28 pagi) dihapus — diganti set irisan lengkap tujuh
    // merek di bawah.
    "ui.overview.charts.ont-type.slices.1_Huawei.",
    "ui.overview.charts.ont-type.slices.2_Fiberhome.",
    "ui.overview.charts.ont-type.slices.5_ZTE.",
    "ui.overview.charts.ont-type.slices.7_Other.",
    "ui.overview.charts.ont-type.slices.2_Lainnya.",
    "ui.overview.charts.ont-type.slices.3_Huawei.",
    "ui.overview.charts.ont-type.slices.4_ZTE.",
    "ui.overview.charts.ont-type.slices.1_Fiberhome.",
    "ui.overview.charts.ont-type.slices.3_Xpon.",
    "ui.overview.charts.ont-type.slices.4_Totolink.",
    "ui.overview.charts.ont-type.slices.5_ZTE.",
    "ui.overview.charts.ont-type.slices.6_MikroTik.",
    // Ejaan kunci ASLI GACS untuk Totolink & MikroTik ternyata
    // "4_TOTO" dan "6_Mikrotik" (huruf kecil) — keduanya lolos dari
    // daftar hapus sebelumnya dan sempat tersisa sebagai irisan
    // hantu di basis data (terdeteksi dari hitungan mongosh
    // 2026-11-28: 24 doc irisan, bukan 21).
    "ui.overview.charts.ont-type.slices.4_TOTO.",
    "ui.overview.charts.ont-type.slices.6_Mikrotik.",
  ];
  const HAPUS_OVERVIEW_ID = [];
  const idOverviewDihapus = gacsConfig
    .filter(c => HAPUS_OVERVIEW_PREFIX.some(p => c._id.startsWith(p)) || HAPUS_OVERVIEW_ID.includes(c._id))
    .map(c => c._id);
  for (let i = gacsConfig.length - 1; i >= 0; i--)
    if (HAPUS_OVERVIEW_PREFIX.some(p => gacsConfig[i]._id.startsWith(p)) || HAPUS_OVERVIEW_ID.includes(gacsConfig[i]._id))
      gacsConfig.splice(i, 1);
  // Kolom TX tambahan (ditulis sebagai slot 17, setelah kolom terakhir
  // GACS; pemetaan kolom di bawah memindahkannya ke slot 9 persis
  // setelah RX): daya pancar ONT dari VP TXPower repo ini, supaya
  // diagnosa optik dua arah terlihat berdampingan di daftar perangkat.
  // Tanpa komponen overview-dot (tidak ada chart TX).
  // Disetujui user 2026-11-28.
  gacsConfig.push(
    { _id: "ui.index.17.label", value: "'TX'" },
    { _id: "ui.index.17.parameter", value: "VirtualParameters.TXPower" },
    { _id: "ui.index.17.type", value: "'container'" },
    { _id: "ui.index.17.components.0.type", value: "'parameter'" },
    // Irisan penutup desain ulang Overview untuk chart Registrasi:
    // pelengkap irisan bawaan agar donutnya utuh (batasnya menempel
    // persis pada batas irisan sebelumnya). Chart Status tidak lagi
    // memakai irisan penutup tambahan — irisan keduanya (2_past5m)
    // sudah menjadi komplemen Online sejak kategori < 24 Jam
    // dihilangkan; doc 3_lama versi sebelumnya dibersihkan lewat
    // HAPUS_CONFIG_ID di bawah.
    { _id: "ui.overview.charts.devreg.slices.5_lama.label", value: "'> 30 Hari'" },
    { _id: "ui.overview.charts.devreg.slices.5_lama.color", value: "\"#CBD5E1\"" },
    { _id: "ui.overview.charts.devreg.slices.5_lama.filter", value: "Events.Registered < (NOW() - 5 * 60 * 1000) - (24 * 30 * 60 * 60 * 1000)" },
    // Irisan chart Merek Perangkat: SEMUA merek seperti referensi
    // GACS (permintaan user 2026-11-28) dengan URUTAN yang
    // ditetapkan user sendiri: ZTE, Huawei, FiberHome, Xpon (ZICG),
    // MikroTik, Totolink (ZIONCOM), dan Lainnya sebagai irisan
    // penutup (meniadakan keenam merek bernama; filter bawaan GACS
    // untuk Other pada dasarnya sama, dipertahankan polanya).
    { _id: "ui.overview.charts.ont-type.slices.1_ZTE.label", value: "'ZTE'" },
    { _id: "ui.overview.charts.ont-type.slices.1_ZTE.color", value: "\"#64748B\"" },
    { _id: "ui.overview.charts.ont-type.slices.1_ZTE.filter", value: "DeviceID.Manufacturer = \"ZTE\"" },
    { _id: "ui.overview.charts.ont-type.slices.2_Huawei.label", value: "'Huawei'" },
    { _id: "ui.overview.charts.ont-type.slices.2_Huawei.color", value: "\"#2563EB\"" },
    { _id: "ui.overview.charts.ont-type.slices.2_Huawei.filter", value: "DeviceID.Manufacturer = \"Huawei Technologies Co., Ltd\" OR DeviceID.Manufacturer = \"EcomTech Technologies Co., Ltd\"" },
    { _id: "ui.overview.charts.ont-type.slices.3_Fiberhome.label", value: "'FiberHome'" },
    { _id: "ui.overview.charts.ont-type.slices.3_Fiberhome.color", value: "\"#0EA5E9\"" },
    { _id: "ui.overview.charts.ont-type.slices.3_Fiberhome.filter", value: "DeviceID.Manufacturer = \"FiberHome\"" },
    { _id: "ui.overview.charts.ont-type.slices.4_Xpon.label", value: "'Xpon'" },
    { _id: "ui.overview.charts.ont-type.slices.4_Xpon.color", value: "\"#F59E0B\"" },
    { _id: "ui.overview.charts.ont-type.slices.4_Xpon.filter", value: "DeviceID.Manufacturer = \"ZICG\"" },
    { _id: "ui.overview.charts.ont-type.slices.5_MikroTik.label", value: "'MikroTik'" },
    { _id: "ui.overview.charts.ont-type.slices.5_MikroTik.color", value: "\"#EF4444\"" },
    { _id: "ui.overview.charts.ont-type.slices.5_MikroTik.filter", value: "DeviceID.Manufacturer = \"MikroTik\"" },
    { _id: "ui.overview.charts.ont-type.slices.6_Totolink.label", value: "'Totolink'" },
    { _id: "ui.overview.charts.ont-type.slices.6_Totolink.color", value: "\"#6366F1\"" },
    { _id: "ui.overview.charts.ont-type.slices.6_Totolink.filter", value: "DeviceID.Manufacturer = \"ZIONCOM\"" },
    { _id: "ui.overview.charts.ont-type.slices.7_Lainnya.label", value: "'Lainnya'" },
    { _id: "ui.overview.charts.ont-type.slices.7_Lainnya.color", value: "\"#CBD5E1\"" },
    { _id: "ui.overview.charts.ont-type.slices.7_Lainnya.filter", value: "DeviceID.Manufacturer <> \"Huawei Technologies Co., Ltd\" AND DeviceID.Manufacturer <> \"EcomTech Technologies Co., Ltd\" AND DeviceID.Manufacturer <> \"FiberHome\" AND DeviceID.Manufacturer <> \"ZICG\" AND DeviceID.Manufacturer <> \"ZIONCOM\" AND DeviceID.Manufacturer <> \"ZTE\" AND DeviceID.Manufacturer <> \"MikroTik\"" },
    // Chart PON (pengganti 'Access Type' GACS; filter getponmode
    // bawaan GACS sehat dan dipertahankan apa adanya).
    { _id: "ui.overview.charts.pon.label", value: "'PON'" },
    { _id: "ui.overview.charts.pon.slices.1_GPON.label", value: "'GPON'" },
    { _id: "ui.overview.charts.pon.slices.1_GPON.color", value: "\"#2563EB\"" },
    { _id: "ui.overview.charts.pon.slices.1_GPON.filter", value: "VirtualParameters.getponmode = \"GPON\" OR VirtualParameters.getponmode = \"X_CU_GPON\"" },
    { _id: "ui.overview.charts.pon.slices.2_EPON.label", value: "'EPON'" },
    { _id: "ui.overview.charts.pon.slices.2_EPON.color", value: "\"#0EA5E9\"" },
    { _id: "ui.overview.charts.pon.slices.2_EPON.filter", value: "VirtualParameters.getponmode = \"EPON\" OR VirtualParameters.getponmode = \"X_CU_EPON\"" },
    { _id: "ui.overview.charts.pon.slices.3_Ethernet.label", value: "'Ethernet'" },
    { _id: "ui.overview.charts.pon.slices.3_Ethernet.color", value: "\"#64748B\"" },
    { _id: "ui.overview.charts.pon.slices.3_Ethernet.filter", value: "VirtualParameters.getponmode = \"Ethernet\" OR VirtualParameters.getponmode = \"\"" },
    // Chart Optical RX (pengganti 'PON Power' GACS yang filternya
    // rusak): ambangnya disamakan dengan kategori pill RX di daftar
    // perangkat — Bagus > -24, Waspada -28 s/d -24, Buruk < -28 dBm —
    // dengan trik koersi * 1 dan penjaga "N/A" seperti chart rxpower.
    { _id: "ui.overview.charts.rxchart.label", value: "'Optical RX'" },
    { _id: "ui.overview.charts.rxchart.slices.1_bagus.label", value: "'Bagus'" },
    { _id: "ui.overview.charts.rxchart.slices.1_bagus.color", value: "\"#10B981\"" },
    { _id: "ui.overview.charts.rxchart.slices.1_bagus.filter", value: "VirtualParameters.RXCategory = \"Bagus\"" },
    { _id: "ui.overview.charts.rxchart.slices.2_waspada.label", value: "'Waspada'" },
    { _id: "ui.overview.charts.rxchart.slices.2_waspada.color", value: "\"#F59E0B\"" },
    { _id: "ui.overview.charts.rxchart.slices.2_waspada.filter", value: "VirtualParameters.RXCategory = \"Waspada\"" },
    { _id: "ui.overview.charts.rxchart.slices.3_buruk.label", value: "'Buruk'" },
    { _id: "ui.overview.charts.rxchart.slices.3_buruk.color", value: "\"#EF4444\"" },
    { _id: "ui.overview.charts.rxchart.slices.3_buruk.filter", value: "VirtualParameters.RXCategory = \"Buruk\"" },
    // Chart Suhu Perangkat (pengganti 'temp' GACS; rentang GACS
    // diperbaiki — sebelumnya ada celah 60-65 °C yang tidak terhitung
    // irisan mana pun — dan perbandingannya dibuat numerik dengan
    // trik * 1 + penjaga "N/A").
    { _id: "ui.overview.charts.suhu.label", value: "'Suhu Perangkat'" },
    { _id: "ui.overview.charts.suhu.slices.1_normal.label", value: "'Normal'" },
    { _id: "ui.overview.charts.suhu.slices.1_normal.color", value: "\"#10B981\"" },
    { _id: "ui.overview.charts.suhu.slices.1_normal.filter", value: "VirtualParameters.gettemp <> \"N/A\" AND VirtualParameters.gettemp <= \"45\"" },
    { _id: "ui.overview.charts.suhu.slices.2_hangat.label", value: "'Hangat'" },
    { _id: "ui.overview.charts.suhu.slices.2_hangat.color", value: "\"#F59E0B\"" },
    { _id: "ui.overview.charts.suhu.slices.2_hangat.filter", value: "VirtualParameters.gettemp <> \"N/A\" AND VirtualParameters.gettemp > \"45\" AND VirtualParameters.gettemp < \"60\"" },
    { _id: "ui.overview.charts.suhu.slices.3_panas.label", value: "'Panas'" },
    { _id: "ui.overview.charts.suhu.slices.3_panas.color", value: "\"#F97316\"" },
    { _id: "ui.overview.charts.suhu.slices.3_panas.filter", value: "VirtualParameters.gettemp <> \"N/A\" AND VirtualParameters.gettemp >= \"60\" AND VirtualParameters.gettemp < \"70\"" },
    { _id: "ui.overview.charts.suhu.slices.4_warning.label", value: "'Warning'" },
    { _id: "ui.overview.charts.suhu.slices.4_warning.color", value: "\"#EF4444\"" },
    { _id: "ui.overview.charts.suhu.slices.4_warning.filter", value: "VirtualParameters.gettemp <> \"N/A\" AND VirtualParameters.gettemp >= \"70\"" },
  );
  // --- Susunan kolom daftar perangkat mengikuti desain referensi user
  // (disetujui 2026-11-28: "dekati semirip mungkin di UI resmi") ---
  // Urutan referensi: TAG, ACTION, SN ONT, STATUS, TIPE, ID, SSID,
  // CLIENT, RX (dBm), TX (dBm), SUHU (°C), UPTIME, IP PPPOE, IP TR-069,
  // MAC, LAST INFORM (+ tautan Show bawaan UI di ujung). Kolom PON dan
  // Reg Time bawaan GACS tidak ada di referensi -> tidak ikut ditulis
  // (data PON tetap ada di halaman detail perangkat). Pemetaan
  // dikerjakan pada level doc (_id ui.index.<slot>.*) supaya nilai
  // parameter tidak berubah; penomoran lama: 0 Tag, 1 Action, 2 Status,
  // 3 PON, 4 ID, 5 SSID, 6 Client, 7 RX, 8 Temp, 9 Uptime, 10 IP PPPoE,
  // 11 IP WAN, 12 SN, 13 Mac, 14 Product Class, 15 Reg Time,
  // 16 Last Inform, 17 TX.
  const PETA_KOLOM = { 0: 0, 1: 1, 12: 2, 2: 3, 14: 4, 4: 5, 5: 6, 6: 7, 7: 8, 17: 9, 8: 10, 9: 11, 10: 12, 11: 13, 13: 14, 16: 15 };
  const LABEL_KOLOM = {
    "ui.index.4.label": "'TIPE'",
    "ui.index.7.label": "'CLIENT'",
    "ui.index.8.label": "'RX (dBm)'",
    "ui.index.9.label": "'TX (dBm)'",
    "ui.index.10.label": "'SUHU (°C)'",
    "ui.index.12.label": "'IP PPPOE'",
    "ui.index.13.label": "'IP TR-069'",
    "ui.index.14.label": "'MAC'",
    "ui.index.15.label": "'LAST INFORM'",
  };
  for (let i = gacsConfig.length - 1; i >= 0; i--) {
    const m = /^ui\.index\.(\d+)\.(.+)$/.exec(gacsConfig[i]._id);
    if (!m) continue;
    const baru = PETA_KOLOM[m[1]];
    if (baru === undefined) { gacsConfig.splice(i, 1); continue; }
    gacsConfig[i]._id = `ui.index.${baru}.${m[2]}`;
  }
  for (const c of gacsConfig)
    if (Object.prototype.hasOwnProperty.call(LABEL_KOLOM, c._id))
      c.value = LABEL_KOLOM[c._id];
  // Doc tambahan pada penomoran BARU (permintaan user 2026-11-28):
  // (1) Kolom SN ONT (slot 2) menjadi tautan ke halaman detail
  //     perangkat — komponen 'device-link' membungkus nilai parameter
  //     dengan <a href="#!/devices/<id>">, sama seperti tautan Show.
  // (2) Nilai RX (slot 8) tampil sebagai pill berwarna seperti gambar
  //     referensi user: kolom dibungkus elemen span.rx-pill dan diberi
  //     komponen overview-dot penanda dari chart khusus 'rxpower'
  //     (tidak masuk grup Overview mana pun, jadi tidak tampil sebagai
  //     chart). Tema menyembunyikan titiknya dan mewarnai pill nilai
  //     mengikuti warna irisannya (tiga kategori: hijau/kuning/merah).
  //     Filter memakai trik koersi `* 1` karena evaluator ekspresi
  //     GenieACS membandingkan string secara leksikografis bila
  //     literalnya string, dan tidak mengonversi bila tipenya beda —
  //     perkalian memaksa parseFloat sehingga perbandingannya numerik.
  const DOC_TAMBAHAN = [
    { _id: "ui.index.2.type", value: "'device-link'" },
    // Fork v22 (permintaan user 2026-11-29): kolom ID (slot 5)
    // menampilkan teks "none" redup bila ID PPPoE kosong, dan
    // kolom SSID (slot 6) tidak bisa diedit inline dari tabel
    // (edit SSID tetap bisa dari halaman detail perangkat).
    { _id: "ui.index.5.emptyText", value: "'none'" },
    { _id: "ui.index.6.noInlineEdit", value: "true" },
    { _id: "ui.index.2.components.0.type", value: "'parameter'" },
    { _id: "ui.index.8.element", value: "'span.rx-pill'" },
    { _id: "ui.index.8.components.1.type", value: "'overview-dot'" },
    { _id: "ui.index.8.components.1.chart", value: "'rxpower'" },
    { _id: "ui.overview.charts.rxpower.label", value: "'RX Power'" },
    // Tiga kategori pill RX (permintaan user 2026-11-28): Bagus
    // (hijau) di atas -24 dBm, Waspada (kuning) -28 s/d -24 dBm,
    // Buruk (merah) di bawah -28 dBm.
    { _id: "ui.overview.charts.rxpower.slices.1_buruk.label", value: "''" },
    { _id: "ui.overview.charts.rxpower.slices.1_buruk.color", value: "\"#EF4444\"" },
    { _id: "ui.overview.charts.rxpower.slices.1_buruk.filter", value: "VirtualParameters.RXPower <> \"N/A\" AND VirtualParameters.RXPower * 1 < -28" },
    { _id: "ui.overview.charts.rxpower.slices.2_waspada.label", value: "''" },
    { _id: "ui.overview.charts.rxpower.slices.2_waspada.color", value: "\"#F59E0B\"" },
    { _id: "ui.overview.charts.rxpower.slices.2_waspada.filter", value: "VirtualParameters.RXPower <> \"N/A\" AND VirtualParameters.RXPower * 1 >= -28 AND VirtualParameters.RXPower * 1 <= -24" },
    { _id: "ui.overview.charts.rxpower.slices.3_bagus.label", value: "''" },
    { _id: "ui.overview.charts.rxpower.slices.3_bagus.color", value: "\"#10B981\"" },
    { _id: "ui.overview.charts.rxpower.slices.3_bagus.filter", value: "VirtualParameters.RXPower <> \"N/A\" AND VirtualParameters.RXPower * 1 > -24" },
  ];
  for (const d of DOC_TAMBAHAN) {
    const ada = gacsConfig.find(c => c._id === d._id);
    if (ada) ada.value = d.value; else gacsConfig.push(d);
  }
  // Doc yang pernah ditulis importer versi sebelumnya dan kini tidak
  // dipakai lagi (irisan penutup "Offline > 24 Jam" chart Status).
  const HAPUS_CONFIG_ID = [
    "ui.overview.charts.online.slices.3_lama.label",
    "ui.overview.charts.online.slices.3_lama.color",
    "ui.overview.charts.online.slices.3_lama.filter",
    // Irisan chart 'rxpower' versi dua kategori (diganti tiga kategori).
    "ui.overview.charts.rxpower.slices.1_lemah.label",
    "ui.overview.charts.rxpower.slices.1_lemah.color",
    "ui.overview.charts.rxpower.slices.1_lemah.filter",
    "ui.overview.charts.rxpower.slices.2_baik.label",
    "ui.overview.charts.rxpower.slices.2_baik.color",
    "ui.overview.charts.rxpower.slices.2_baik.filter",
  ];
  // Seluruh ui.index.* di database dihapus lalu ditulis ulang dari set
  // final di atas. Upsert saja tidak cukup: doc pada penomoran lama
  // yang tidak punya padanan di set baru (slot 16/17 lama, kolom PON &
  // Reg Time, titik berkategori RX/Temp, dan sisa pra-GACS seperti
  // ui.index.2.parameter) akan bertahan sebagai kolom hantu / isian
  // yang salah tempat.
  const hapusIndex = await db.collection("config").deleteMany({ _id: /^ui\.index\./ });
  console.log(`kolom daftar perangkat dibangun ulang: ${hapusIndex.deletedCount} entri ui.index lama dihapus, ditulis ulang sesuai urutan referensi`);
  for (const c of gacsConfig)
    await db.collection("config").replaceOne({ _id: c._id }, c, { upsert: true });
  if (SISA_CONFIG_LAMA.length) {
    const hapusSisa = await db.collection("config").deleteMany({ _id: { $in: SISA_CONFIG_LAMA } });
    console.log(`sisa config pra-GACS dihapus dari config: ${hapusSisa.deletedCount} dari ${SISA_CONFIG_LAMA.length} entri (${SISA_CONFIG_LAMA.join(", ")})`);
  }
  if (HAPUS_CONFIG_ID.length) {
    const hapusLama = await db.collection("config").deleteMany({ _id: { $in: HAPUS_CONFIG_ID } });
    console.log(`config versi sebelumnya dihapus: ${hapusLama.deletedCount} dari ${HAPUS_CONFIG_ID.length} entri (${HAPUS_CONFIG_ID.join(", ")})`);
  }
  if (idOverviewDihapus.length) {
    await db.collection("config").deleteMany({ _id: { $in: idOverviewDihapus } });
    console.log(`desain ulang Overview: ${idOverviewDihapus.length} entri chart/irisan lama dihapus dari config`);
  }
  // Bangun ulang irisan chart Merek: hapus SEMUA doc irisan ont-type
  // di database yang tidak ada di set final. Daftar hapus berbasis
  // prefix/id eksplisit TIDAK cukup untuk doc yang dulu ditulis blok
  // tambahan importer sendiri (bukan berasal dari gacs-config.json):
  // doc itu tidak pernah tersaring dari daftar upsert, jadi id-nya
  // tidak pernah masuk daftar hapus dan ia bertahan sebagai irisan
  // duplikat setiap penomoran irisan diganti (terbukti 2026-11-28:
  // 13 irisan dari tiga susunan berbeda tertinggal bersamaan).
  // Pola yang sama seperti pembangunan ulang ui.index di atas.
  const polaIrisanMerek = /^ui\.overview\.charts\.ont-type\.slices\./;
  const idFinal = new Set(gacsConfig.map(c => c._id));
  const docIrisanDb = await db.collection("config").find({ _id: polaIrisanMerek }, { projection: { _id: 1 } }).toArray();
  const idIrisanBasi = docIrisanDb.map(d => d._id).filter(id => !idFinal.has(id));
  if (idIrisanBasi.length) {
    const hapusIrisan = await db.collection("config").deleteMany({ _id: { $in: idIrisanBasi } });
    console.log(`irisan Merek dibangun ulang: ${hapusIrisan.deletedCount} entri irisan lama dihapus dari config`);
  }
  console.log(`config UI resmi (basis GACS) terpasang: ${gacsConfig.length} entri`);

  // Virtual parameter GACS (19) + TXPower tambahan repo ini = 20 berkas —
  // semuanya read-only (declare saja) dan teruji di ONT campuran merek
  // Indonesia, termasuk RXPower/TXPower multi-vendor.
  const gacsVpDir = path.join(ROOT, "virtual-parameters", "gacs");
  const gacsVps = fs.readdirSync(gacsVpDir).filter(f => f.endsWith(".js"));
  for (const file of gacsVps) {
    const name = file.replace(/\.js$/, "");
    const script = fs.readFileSync(path.join(gacsVpDir, file), "utf8");
    await db.collection("virtualParameters").replaceOne({ _id: name }, { _id: name, script }, { upsert: true });
  }
  console.log(`virtualParameters GACS terpasang: ${gacsVps.length}`);

  await client.close();
  console.log("Import selesai. Restart layanan GenieACS agar konfigurasi dimuat.");
}
main().catch(e => { console.error("Import GAGAL:", e.message); process.exit(1); });
