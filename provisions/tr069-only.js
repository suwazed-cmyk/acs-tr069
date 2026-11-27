// Provision: tr069-only — MODE FINAL (sesuai keputusan operator)
// =====================================================================
// Prinsipnya:
// - Di ONT, teknisi HANYA mengisi: TR069 Enable = Enable, URL ACS,
//   Inform Enable = Enable. Username/password bawaan pabrik dibiarkan.
// - Setelah inform pertama masuk, provision ini mengisi/merapikan
//   SISA kolom TR-069 saja: Username, Password, Connection Request
//   Username, Connection Request Password, Inform Interval.
// - URL TIDAK ditimpa provision ini (URL adalah satu-satunya isian
//   manual, dan membiarkannya membuat ONT tidak terkunci bila ACS
//   suatu saat pindah alamat — cukup isi URL baru di ONT/OLT).
// - Setting lain (PPPoE, WiFi, LAN, dll.) TIDAK disentuh sama sekali.
//   Perubahan hanya dari edit manual admin di UI GenieACS.
//
// Connection Request Path & Port juga tidak diset: itu alamat ONT
// sendiri, dilaporkan ONT ke ACS (read-only), bukan diisi ACS.
//
// GANTI 4 nilai di bawah ini sebelum provision dipasang.
// =====================================================================
const ACS_USER = "acsuser";       // Username ONT -> ACS
const ACS_PASS = "GANTI_PASSWORD_ACS";
const CR_USER  = "acs";           // Username ACS -> ONT (Summon)
const CR_PASS  = "GANTI_PASSWORD_CR";
const INFORM_INTERVAL = 300;      // detik — samakan dgn kebiasaan Anda (300 pd contoh ONT).
                                  // Naikkan ke 600 bila device > 500 agar CWMP tidak banjir.

const now = Date.now(86400000); // cache 1 hari: nilai ditegaskan ulang maks. 1x sehari, tidak tiap inform

declare("InternetGatewayDevice.ManagementServer.Username",
  {path: now, value: now}, {value: ACS_USER});
declare("InternetGatewayDevice.ManagementServer.Password",
  {path: now, value: now}, {value: ACS_PASS});
declare("InternetGatewayDevice.ManagementServer.ConnectionRequestUsername",
  {path: now, value: now}, {value: CR_USER});
declare("InternetGatewayDevice.ManagementServer.ConnectionRequestPassword",
  {path: now, value: now}, {value: CR_PASS});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformEnable",
  {path: now, value: now}, {value: true});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformInterval",
  {path: now, value: now}, {value: INFORM_INTERVAL});
