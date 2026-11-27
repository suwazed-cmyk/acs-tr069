// Get TXPower — tambahan repo ini (bukan bawaan GACS), disetujui user
// 2026-11-28. Cerminan RXPower.js: kandidat jalur vendor yang sama,
// daun TXPower.
// Alasan ada VP ini: RX saja tidak cukup — kalau laser ONT melemah (TX
// drop), ACS buta tanpa TX. Nilai TX normal GPON 0..+4 dBm, EPON sampai +7.
//
// Format nilai mentah berbeda-beda antar vendor/firmware, jadi toDbm()
// mencoba tiga tafsir secara berurutan dan hanya menerima hasil yang
// masuk akal untuk TX (-10..+10 dBm); yang tidak masuk akal dianggap
// tidak ada dan lanjut ke kandidat berikutnya (pola yang sama seperti
// RXPower yang melewati nilai 0/kosong/bukan-angka):
//   1. dBm langsung, mis. "2.34" atau "2.5 dBm" (paling umum)
//   2. Dbm1000 (TR-181), mis. 2500 -> 2.5 dBm
//   3. Mentah satuan 1e-7 W ala ZTE, mis. 20000 -> 3.01 dBm
// Angka 0 diperlakukan sebagai "tidak ada bacaan", seperti di RXPower.
const candidates = [
  "InternetGatewayDevice.WANDevice.*.X_ZTE-COM_WANPONInterfaceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_EponInterfaceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_GponInterfaceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_EponInterfaceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_GponInterfaceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_CU_WANEPONInterfaceConfig.OpticalTransceiver.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_GponInterafceConfig.TXPower",
  "InternetGatewayDevice.WANDevice.*.X_FH_GponInterfaceConfig.TXPower",
  "InternetGatewayDevice.X_ALU_OntOpticalParam.TXPower",
  "InternetGatewayDevice.DeviceInfo.XponInterface.TXPower"
];

function round2(n) {
  return Math.round(n * 100) / 100;
}

function toDbm(raw) {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = typeof raw === "number" ? raw : parseFloat(String(raw));
  if (isNaN(num) || num === 0) return null;
  if (num < 0) return num >= -10 ? round2(num) : null; // sudah dBm (defensif)
  if (num <= 10) return round2(num); // dBm langsung
  const milli = num / 1000; // Dbm1000 (TR-181)
  if (milli >= 0 && milli <= 7) return round2(milli);
  const db = 30 + Math.log10(num * Math.pow(10, -7)) * 10; // mentah 1e-7 W ala ZTE
  if (db >= -5 && db <= 10) return Math.ceil(db * 100) / 100;
  return null;
}

let m = "N/A";

for (const path of candidates) {
  if (m !== "N/A") break;
  const found = declare(path, {value: Date.now()});
  if (!found.size) continue;
  for (const p of found) {
    const raw = p.value && p.value[0];
    const dbm = toDbm(raw);
    if (dbm === null) continue;
    m = dbm;
    break;
  }
}

return {writable: false, value: [m, "xsd:string"]};
