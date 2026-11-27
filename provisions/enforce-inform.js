// Provision: enforce-inform — penegakan interval inform di SETIAP session
// =====================================================================
// Melengkapi tr069-only (yang mengisi sisa kolom TR-069 sekali saat
// bootstrap). Provision ini dipasang di preset "readonly" (jalan setiap
// inform) dan HANYA memeriksa dua kolom PeriodicInform*:
// - PeriodicInformEnable harus true
// - PeriodicInformInterval harus INFORM_INTERVAL
// Bila ada ONT yang intervalnya menyimpang — diubah manual di ONT atau
// warisan konfigurasi ACS lama, mis. 1200 — ACS mengembalikannya pada
// session itu juga. Kolom lain (PPPoE, WiFi, kredensial, dll.) tidak
// disentuh sama sekali, sesuai mode manual.
//
// Pemeriksaan memakai stempel segar Date.now() (bukan cache harian
// seperti tr069-only): nilai ONT dibaca ulang tiap session, jadi
// penyimpangan terkoreksi pada inform berikutnya. Untuk ONT berinterval
// 1200, koreksi datang paling lama 20 menit lagi; setelah itu ritmenya
// kembali 300 dan koreksi berikutnya praktis seketika.
// Batasan wajar: ACS hanya bisa mengoreksi ONT yang sedang session —
// ONT yang informnya mati total tetap perlu disentuh sekali (Summon /
// reboot) sebelum bisa ditegakkan.
// =====================================================================
const INFORM_INTERVAL = 300;      // detik — disuntik importer (env GENIEACS_IMPORT_INTERVAL)

const now = Date.now();
declare("InternetGatewayDevice.ManagementServer.PeriodicInformEnable",
  {path: now, value: now}, {value: true});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformInterval",
  {path: now, value: now}, {value: INFORM_INTERVAL});
