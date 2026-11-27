// Provision: auto-brand — parameter mengikuti merek/model ONT
// Membaca Manufacturer + ModelName dari ONT, lalu memilih indeks WiFi 5 GHz
// yang sesuai. PPPoE memakai wildcard (tidak peduli merek/indeks).
// Nilai per pelanggan (pppoe_user, ssid, dst.) dibaca dari Tags device —
// tags dipasang per Serial Number lewat NBI API (lihat docs/06).
const now = Date.now(86400000);

function readOne(path) {
  let r = declare(path, {value: 1});
  for (let v of r) if (v.value && v.value[0] !== undefined) return String(v.value[0]);
  return "";
}

let mfr   = readOne("InternetGatewayDevice.DeviceInfo.Manufacturer");
let model = readOne("InternetGatewayDevice.DeviceInfo.ModelName");
let sn    = readOne("InternetGatewayDevice.DeviceInfo.SerialNumber");
log("auto-brand: " + mfr + " / " + model + " / SN " + sn);

let idx24 = 1;
let idx5g = 0; // 0 = jangan set 5 GHz (belum dikenal / single band)

let m = (mfr + " " + model).toLowerCase();
if (m.includes("zte")) {
  idx5g = 5;
  if (model.toUpperCase().includes("F609")) idx5g = 0;
} else if (m.includes("huawei")) {
  idx5g = 2;
} else if (m.includes("fiberhome")) {
  idx5g = 2;
}
// Merek lain: idx5g tetap 0 — tambahkan cabang setelah verifikasi 1 unit.

// PPPoE (wildcard)
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Username",
  {path: now, value: now}, {value: ext("tags", "pppoe_user")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Password",
  {path: now, value: now}, {value: ext("tags", "pppoe_pass")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.NATEnabled",
  {path: now, value: now}, {value: true});

// WiFi 2.4 GHz (semua merek)
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx24 + ".SSID",
  {path: now, value: now}, {value: ext("tags", "ssid")});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx24 + ".KeyPassphrase",
  {path: now, value: now}, {value: ext("tags", "ssid_pass")});

// WiFi 5 GHz (hanya bila indeks mereknya dikenal)
if (idx5g > 0) {
  declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx5g + ".SSID",
    {path: now, value: now}, {value: ext("tags", "ssid5g")});
  declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx5g + ".KeyPassphrase",
    {path: now, value: now}, {value: ext("tags", "ssid5g_pass")});
}
