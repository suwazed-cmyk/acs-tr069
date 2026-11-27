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
  const ACS_USER = process.env.GENIEACS_IMPORT_ACS_USER || "acsuser";
  const ACS_PASS = process.env.GENIEACS_IMPORT_ACS_PASS || "GANTI_PASSWORD_ACS";
  const CR_USER  = process.env.GENIEACS_IMPORT_CR_USER  || "acs";
  const CR_PASS  = process.env.GENIEACS_IMPORT_CR_PASS  || "GANTI_PASSWORD_CR";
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
  ];
  for (const p of provisions)
    await db.collection("provisions").replaceOne({ _id: p._id }, p, { upsert: true });
  console.log(`provisions terpasang: ${provisions.map(p => p._id).join(", ")}`);

  const vpMap = { "pppoe-username.js": "PPPoEUsername", "wan-ip-address.js": "WANIPAddress", "ssid.js": "SSID" };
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
      configurations: [{ type: "provision", name: "readonly-refresh", args: null }] },
  ];
  for (const p of presets)
    await db.collection("presets").replaceOne({ _id: p._id }, p, { upsert: true });
  console.log(`presets terpasang: ${presets.map(p => p._id).join(", ")}`);
  console.log("Catatan: provision tr069-only-tr181 terpasang TANPA preset (agar tidak jalan di ONT TR-098). Bila Anda punya ONT TR-181, buat preset bootstrap untuknya manual di UI — lihat presets/presets-mode-manual.md.");

  // --- Kustomisasi UI RESMI (aman): kolom tabel device + filter pencarian ---
  // Skema mengikuti bawaan GenieACS v1.2 (lib/init.ts): config ui.index.* dan
  // ui.filters.*. Hanya tampilan — tidak mengubah data atau perilaku ACS.
  const uiConfig = [
    // Kolom halaman Devices
    { _id: "ui.index.0.type", value: "'device-link'" },
    { _id: "ui.index.0.label", value: "'Serial Number'" },
    { _id: "ui.index.0.parameter", value: "DeviceID.SerialNumber" },
    { _id: "ui.index.0.components.0.type", value: "'parameter'" },
    { _id: "ui.index.1.label", value: "'Merek'" },
    { _id: "ui.index.1.parameter", value: "DeviceID.Manufacturer" },
    { _id: "ui.index.2.label", value: "'Product Class'" },
    { _id: "ui.index.2.parameter", value: "DeviceID.ProductClass" },
    { _id: "ui.index.3.label", value: "'IP WAN'" },
    { _id: "ui.index.3.parameter", value: "VirtualParameters.WANIPAddress" },
    { _id: "ui.index.4.label", value: "'SSID'" },
    { _id: "ui.index.4.parameter", value: "VirtualParameters.SSID" },
    { _id: "ui.index.5.label", value: "'User PPPoE'" },
    { _id: "ui.index.5.parameter", value: "VirtualParameters.PPPoEUsername" },
    { _id: "ui.index.6.label", value: "'Firmware'" },
    { _id: "ui.index.6.parameter", value: "InternetGatewayDevice.DeviceInfo.SoftwareVersion" },
    { _id: "ui.index.7.type", value: "'container'" },
    { _id: "ui.index.7.label", value: "'Inform Terakhir'" },
    { _id: "ui.index.7.element", value: "'span.inform'" },
    { _id: "ui.index.7.parameter", value: "DATE_STRING(Events.Inform)" },
    { _id: "ui.index.7.components.0.type", value: "'parameter'" },
    { _id: "ui.index.7.components.1.chart", value: "'online'" },
    { _id: "ui.index.7.components.1.type", value: "'overview-dot'" },
    { _id: "ui.index.8.type", value: "'tags'" },
    { _id: "ui.index.8.label", value: "'Tags'" },
    { _id: "ui.index.8.parameter", value: "Tags" },
    { _id: "ui.index.8.unsortable", value: "true" },
    { _id: "ui.index.8.writable", value: "false" },
    // Filter pencarian di halaman Devices
    { _id: "ui.filters.0.label", value: "'Serial number'" },
    { _id: "ui.filters.0.parameter", value: "DeviceID.SerialNumber" },
    { _id: "ui.filters.0.type", value: "'string'" },
    { _id: "ui.filters.1.label", value: "'Product class'" },
    { _id: "ui.filters.1.parameter", value: "DeviceID.ProductClass" },
    { _id: "ui.filters.1.type", value: "'string'" },
    { _id: "ui.filters.2.label", value: "'Merek'" },
    { _id: "ui.filters.2.parameter", value: "DeviceID.Manufacturer" },
    { _id: "ui.filters.2.type", value: "'string'" },
    { _id: "ui.filters.3.label", value: "'Tag'" },
    { _id: "ui.filters.3.type", value: "'tag'" },
    { _id: "ui.filters.4.label", value: "'IP WAN'" },
    { _id: "ui.filters.4.parameter", value: "VirtualParameters.WANIPAddress" },
    { _id: "ui.filters.4.type", value: "'string'" },
    { _id: "ui.filters.5.label", value: "'SSID'" },
    { _id: "ui.filters.5.parameter", value: "VirtualParameters.SSID" },
    { _id: "ui.filters.5.type", value: "'string'" },
    { _id: "ui.filters.6.label", value: "'User PPPoE'" },
    { _id: "ui.filters.6.parameter", value: "VirtualParameters.PPPoEUsername" },
    { _id: "ui.filters.6.type", value: "'string'" },
  ];
  for (const c of uiConfig)
    await db.collection("config").replaceOne({ _id: c._id }, c, { upsert: true });
  console.log(`config UI resmi terpasang: ${uiConfig.length} entri (kolom ui.index + filter ui.filters)`);

  await client.close();
  console.log("Import selesai. Restart layanan GenieACS agar konfigurasi dimuat.");
}
main().catch(e => { console.error("Import GAGAL:", e.message); process.exit(1); });
