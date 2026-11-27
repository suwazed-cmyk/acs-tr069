// pppoe User (index page) — versi perbaikan dari GACS.
//
// Versi GACS asli kosong di hampir semua armada FiberHome walau
// Username koneksi routed ada di cache: logika lewati-bridge-nya
// membaca ConnectionType lewat properti .value pada hasil declare
// (tidak andal di sandbox GenieACS) di tengah loop berurutan CD.1..5,
// sehingga evaluasi VP kerap berhenti/fault sebelum mencapai koneksi
// routed di CD.3. pppoeIP lolos hanya karena string pembandingnya
// 'bridge' tidak pernah cocok dengan nilai asli 'PPPoE_Bridged'.
//
// Versi ini memakai pola yang terbukti di armada ini (lihat PonMac):
// satu declare wildcard untuk semua Username + satu untuk semua
// ConnectionType, lalu pilih:
//   lintasan 1: Username terisi dari koneksi BUKAN PPPoE_Bridged
//               (koneksi routed — identitas pelanggan yang benar);
//   lintasan 2: Username terisi pertama dari koneksi mana pun
//               (sebagian FiberHome menyimpan username juga di
//               konfigurasi koneksi bridge-nya; itu tetap identitas
//               pelanggan yang benar dan lebih baik daripada kosong).
// Unit bridge murni yang ONT-nya memang tidak menyimpan username
// (mis. ZTE dengan PPPoE di router pelanggan) tetap kosong — itu
// data asli, bukan bug.
let types = {};
let typeRes = declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.ConnectionType", {value: Date.now()});
if (typeRes && typeRes.size) {
  for (let p of typeRes) {
    if (p.value) types[p.path.replace(/\.ConnectionType$/, "")] = p.value[0];
  }
}

let firstAny = "";
let firstRouted = "";
let userRes = declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Username", {value: Date.now()});
if (userRes && userRes.size) {
  for (let p of userRes) {
    if (!p.value || !p.value[0]) continue;
    if (!firstAny) firstAny = p.value[0];
    let prefix = p.path.replace(/\.Username$/, "");
    if (types[prefix] !== "PPPoE_Bridged") {
      firstRouted = p.value[0];
      break;
    }
  }
}

return {writable: false, value: [firstRouted || firstAny, "xsd:string"]};
