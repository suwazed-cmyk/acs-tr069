// Mendapatkan informasi PON
// Diperbaiki dari versi GACS: versi asli hanya membaca WANAccessType instance
// pertama dan langsung jatuh ke "Ethernet" bila isinya bukan PON. Sebagian
// firmware (mis. FD514GD-R460) melaporkan WANAccessType = "Ethernet" pada
// satu-satunya WANDevice padahal ONT GPON. Versi ini memeriksa semua instance
// WANAccessType, lalu X_HW_UpPortMode (Huawei), lalu keberadaan parameter
// antarmuka PON per vendor sebagai bukti mode.
let pon = "";

function classify(text) {
  const t = String(text || "").toUpperCase();
  if (t.includes("EPON")) return "EPON";
  if (t.includes("GPON")) return "GPON";
  if (t.includes("PON")) return "GPON";
  return "";
}

// 1) Semua instance WANAccessType
const accessTypes = declare(
  "InternetGatewayDevice.WANDevice.*.WANCommonInterfaceConfig.WANAccessType",
  {value: Date.now()}
);
if (accessTypes.size) {
  for (const p of accessTypes) {
    const c = classify(p.value && p.value[0]);
    if (c) {
      pon = c;
      break;
    }
  }
}

// 2) Mode port uplink Huawei
if (!pon) {
  const upPort = declare("InternetGatewayDevice.DeviceInfo.X_HW_UpPortMode", {
    value: Date.now()
  });
  if (upPort.size) pon = classify(upPort.value && upPort.value[0]);
}

// 3) Keberadaan parameter daun antarmuka PON per vendor. Sengaja memakai
// parameter daun (RXPower), bukan objek induknya: declare() pada jalur
// objek tidak selalu menghasilkan size > 0 di GenieACS, sedangkan jalur
// daun pasti terhitung bila parameternya ada (terbukti di VP RXPower).
const gponLeaves = [
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_FH_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_GponInterafceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_GponInterfaceConfig.RXPower",
  "InternetGatewayDevice.X_ALU_OntOpticalParam.RXPower",
  "InternetGatewayDevice.DeviceInfo.XponInterface.RXPower"
];
const eponLeaves = [
  "InternetGatewayDevice.WANDevice.*.X_CT-COM_EponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CMCC_EponInterfaceConfig.RXPower",
  "InternetGatewayDevice.WANDevice.*.X_CU_WANEPONInterfaceConfig.OpticalTransceiver.RXPower"
];

if (!pon) {
  for (const path of gponLeaves) {
    if (declare(path, {value: Date.now()}).size) {
      pon = "GPON";
      break;
    }
  }
}
if (!pon) {
  for (const path of eponLeaves) {
    if (declare(path, {value: Date.now()}).size) {
      pon = "EPON";
      break;
    }
  }
}

// 4) Pengecualian merek seperti versi asli
if (!pon) {
  const brand = declare("DeviceID.Manufacturer", {
    value: Date.now(86400000)
  }).value[0];
  if (brand === "RAISECOM" || brand === "Raisecom") pon = "GPON";
}

if (!pon) pon = "Ethernet";

return {writable: false, value: [pon, "xsd:string"]};
