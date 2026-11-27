// Mac Address perangkat — versi perbaikan dari GACS.
//
// Kolom "Mac" di daftar perangkat menunjuk VP ini (importir mengganti
// parameter kolom ui.index.13 dari parameter langsung menjadi VP ini).
// Paket GACS asli bermasalah dua lapis di armada ini:
//  1. Kolomnya menunjuk langsung WANPPPConnection.1.MACAddress milik
//     WANConnectionDevice.1 — di sini itu layanan PPPoE_Bridged, yang
//     dilaporkan firmware FiberHome sebagai 00:00:00:00:00:00, sehingga
//     kolom berisi MAC nol; dan bila daun itu belum terambil, kosong.
//  2. VP PonMac asli mengambil nilai pertama dari sumbernya TANPA
//     validasi, jadi nilai nol/placeholder ikut lolos.
// Di sini semua kandidat divalidasi: harus berformat MAC dan BUKAN
// 00:00:00:00:00:00. Urutan sumber:
//   1. DeviceInfo.MACAddress — MAC bodi/stiker (FiberHome terbukti
//      mengisinya, sama dengan MAC LAN-nya)
//   2. LANHostConfigManagement.MACAddress — umumnya sama dengan no. 1
//   3. DeviceInfo.X_CU_SerialNumber — hanya dipakai bila formatnya MAC
//   4. MAC WANPPPConnection semua layanan — yang routed berisi MAC asli
//      (yang bridge nol, otomatis terlewati oleh validasi)
//   5. MAC WANIPConnection semua layanan — cadangan terakhir
function validMac(v) {
  return typeof v === "string" &&
    /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(v) &&
    v.toUpperCase() !== "00:00:00:00:00:00";
}
function firstValid(res) {
  if (!res || !res.size) return "";
  for (let p of res) {
    if (p.value && validMac(p.value[0])) return p.value[0];
  }
  return "";
}

let m = "";
m = firstValid(declare("InternetGatewayDevice.DeviceInfo.MACAddress", {value: Date.now()}));
if (!m) m = firstValid(declare("InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.MACAddress", {value: Date.now()}));
if (!m) m = firstValid(declare("InternetGatewayDevice.DeviceInfo.X_CU_SerialNumber", {value: Date.now()}));
if (!m) m = firstValid(declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.MACAddress", {value: Date.now()}));
if (!m) m = firstValid(declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANIPConnection.*.MACAddress", {value: Date.now()}));

return {writable: false, value: [m, "xsd:string"]};
