// Get RXPower
// Diperbaiki dari versi GACS: versi asli memakai rantai else-if yang berhenti
// di jalur pertama yang ADA, walau nilainya tidak bisa dipakai (mis. string
// "-21.079054  dBm" dari X_CT-COM_GponInterfaceConfig gagal dibandingkan
// sebagai angka -> NaN -> hasil akhir "N/A", padahal jalur lain berisi nilai
// yang benar). Versi ini memilah angka dari nilai mentah (parseFloat tahan
// akhiran satuan " dBm") dan melanjutkan ke jalur berikutnya bila nilai di
// jalur sebelumnya 0 / kosong / bukan angka.
const candidates = [
  "InternetGatewayDevice.WANDevice.*.X_ZTE-COM_WANPONInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_EponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_EponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CU_WANEPONInterfaceConfig.OpticalTransceiver.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_GponInterafceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_FH_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.X_ALU_OntOpticalParam.RXPower",
  "InternetGatewayDevice.DeviceInfo.XponInterface.RXPower"
];

let m = "N/A";

for (const path of candidates) {
  if (m !== "N/A") break;
  const found = declare(path, {value: Date.now()});
  if (!found.size) continue;
  for (const p of found) {
    const raw = p.value && p.value[0];
    if (raw === undefined || raw === null || raw === "") continue;
    const num = typeof raw === "number" ? raw : parseFloat(String(raw));
    if (isNaN(num) || num === 0) continue;
    if (num < 0) {
      // Sudah dalam dBm
      m = Math.round(num * 100) / 100;
    } else {
      // Nilai mentah (satuan 1e-7 W ala ZTE) -> konversi ke dBm
      const db = 30 + Math.log10(num * Math.pow(10, -7)) * 10;
      m = Math.ceil(db * 100) / 100;
    }
    break;
  }
}

return {writable: false, value: [m, "xsd:string"]};
