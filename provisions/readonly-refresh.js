// Provision: readonly-refresh — mode manual / baca saja.
//
// Pola declare meniru provision `default` GACS yang sudah teruji, DENGAN
// SATU PERBEDAAN PENTING: di sini TIDAK ADA argumen ketiga {value: ...}
// pada declare mana pun, jadi GenieACS hanya MEMBACA (refresh) nilai dari
// ONT dan TIDAK PERNAH menulis/mengubah apa pun. Semua declare memakai
// pasangan {path, value} dengan jendela cache (Date.now(interval) ala
// GenieACS) — pola {path} saja / wildcard terbukti tidak memicu GenieACS
// mengambil nilai & menghitung virtual parameter.
//
// Perubahan konfigurasi hanya terjadi bila admin mengedit parameter
// secara manual di UI GenieACS atau via task NBI.

const daily = Date.now(86400000);
const hourly = Date.now(3600000);
const minutes = Date.now(60000);

// --- Parameter dasar ONT (TR-098) ---
declare("InternetGatewayDevice.DeviceInfo.*", {path: daily, value: daily});
// Daun sub-objek DeviceInfo yang benar-benar dipakai hanyalah
// XponInterface.* (RXPower, TXPower, tegangan & arus bias laser) —
// declare dipersempit ke objek itu saja. Declare lebar
// DeviceInfo.*.* dicoba 2026-11-28 dan terbukti berbahaya: pada ONT
// CT-COM (ZICG F613) DeviceInfo memuat belasan sub-objek
// X_CT-COM_* yang penemuan namanya (GetParameterNames) tidak pernah
// selesai di dalam sesi — sesi readonly selalu mati oleh batas
// 255 RPC sebelum VP sempat dievaluasi (terbukti dari dump debug
// CWMP: ratusan GPN didominasi DeviceInfo.X_CT-COM_*). VP lain
// yang membaca daun DeviceInfo (kredensial web/telecom) menyatakan
// inputnya sendiri saat dievaluasi, jadi tidak tergantung declare
// lebar ini.
declare("InternetGatewayDevice.DeviceInfo.XponInterface", {path: hourly});
declare("InternetGatewayDevice.DeviceInfo.XponInterface.*", {path: hourly, value: hourly});
declare("InternetGatewayDevice.DeviceInfo.XponInterface.*.*", {path: hourly, value: hourly});
// Parameter optik Huawei/Alcatel di level IGD (bukan DeviceInfo).
declare("InternetGatewayDevice.X_ALU_OntOpticalParam.*", {path: hourly, value: hourly});
declare("InternetGatewayDevice.ManagementServer.*", {path: daily, value: daily});
// Declare level OBJEK (path saja, tanpa value): memicu penemuan instance
// (GetParameterNames) untuk objek-objek tabel halaman detail. Tabel
// "WAN PPP"/"WAN IP"/"SSID-LIST" di UI terikat ke objek wildcard dan
// hanya menggambar instance yang OBJEKNYA sudah ditemukan — daun yang
// ter-cache saja tidak cukup (terbukti: daun CD.3 lengkap di cache tapi
// tabel WAN PPP hanya menggambar instance milik WANConnectionDevice.1).
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection", {path: hourly});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANIPConnection", {path: hourly});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration", {path: hourly});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.*", {path: hourly, value: hourly});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANIPConnection.*.*", {path: hourly, value: hourly});
// Objek optik vendor setingkat WANDevice (X_FH_GponInterfaceConfig,
// X_CT-COM_GponInterfaceConfig, X_CMCC_*, X_CU_*) beserta
// WANCommonInterfaceConfig: daunnya — RXPower, TXPower,
// TransceiverTemperature, WANAccessType — TIDAK berada di bawah
// WANConnectionDevice, jadi declare WAN di atas tidak pernah
// mengambil nilainya. Pada ONT yang optiknya juga tampil lewat
// DeviceInfo.XponInterface (FiberHome) kekosongan ini tertutup, tapi
// pada ZICG B4E46B-F613-ZICG276F5239 simpul optiknya ter-cache tanpa
// _value sehingga VP optik (RXPower/TXPower/gettemp/getponmode)
// tidak pernah terisi. Pola *.*.* mencakup semua objek setingkat
// WANDevice sekaligus. (Perintah user 2026-11-28.)
declare("InternetGatewayDevice.WANDevice.*.*.*", {path: hourly, value: hourly});
// Statistik trafik per koneksi WAN (Bytes/Packets terkirim-diterima).
// Stats.* adalah sub-objek di bawah level yang di-declare di atas, jadi
// sebelumnya tidak pernah terambil. Baris IP ditambahkan juga untuk
// unit bridge (internet lewat WANIPConnection, mis. FD514GD) — bukan
// hanya PPPoE. (Disetujui user 2026-11-28.)
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.Stats.*", {path: hourly, value: hourly});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANIPConnection.*.Stats.*", {path: hourly, value: hourly});
// Pola diakhiri *.* (level daun), BUKAN * (level instance): declare pada
// level instance tidak mengambil parameter daun instance lain — terbukti
// di lapangan, SSID WLANConfiguration.2-8 tidak pernah masuk cache
// sehingga halaman detail menampilkan baris kosong, padahal ONT
// mengekspos kedelapan instance.
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.*", {path: hourly, value: hourly});
// Sub-objek AssociatedDevice (tabel "Wifi Connected SSIDn" di halaman
// detail): objek + daunnya harus dideclare eksplisit, kalau tidak
// tabelnya "No instances" walau SSID-LIST menunjukkan ada perangkat
// terhubung (jumlahnya dari WLAN_AssociatedDeviceNumberOfEntries).
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.AssociatedDevice", {path: hourly});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.AssociatedDevice.*.*", {path: hourly, value: hourly});
declare("InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.*", {path: daily, value: daily});
declare("InternetGatewayDevice.LANDevice.1.Hosts.Host", {path: minutes});
declare("InternetGatewayDevice.LANDevice.1.Hosts.Host.*.*", {path: minutes, value: minutes});
// Status port LAN fisik — objek + daun LANEthernetInterfaceConfig
// (Status/Enable/MaxBitRate/DuplexMode per port). Jawaban cepat untuk
// "kabel LAN tidak terdeteksi" tanpa kirim teknisi. UI GACS sudah
// punya baris X_HW_L3Enable untuk objek ini; declare ini yang mengisi
// nilainya. (Disetujui user 2026-11-28.)
declare("InternetGatewayDevice.LANDevice.1.LANEthernetInterfaceConfig", {path: hourly});
declare("InternetGatewayDevice.LANDevice.1.LANEthernetInterfaceConfig.*.*", {path: hourly, value: hourly});

// --- Parameter dasar ONT (TR-181, seperlunya) ---
declare("Device.DeviceInfo.*", {path: daily, value: daily});
declare("Device.ManagementServer.*", {path: daily, value: daily});

// --- Virtual parameter GACS: dinyatakan SATU PER SATU (bukan wildcard)
//     agar script VP-nya dievaluasi GenieACS pada session ini. ---
declare("VirtualParameters.RXPower", {path: minutes, value: minutes});
declare("VirtualParameters.RXCategory", {path: minutes, value: minutes});
declare("VirtualParameters.TXPower", {path: minutes, value: minutes});
declare("VirtualParameters.gettemp", {path: minutes, value: minutes});
declare("VirtualParameters.activedevices", {path: minutes, value: minutes});
declare("VirtualParameters.pppoeIP", {path: minutes, value: minutes});
declare("VirtualParameters.getdeviceuptime", {path: minutes, value: minutes});
declare("VirtualParameters.getpppuptime", {path: minutes, value: minutes});
declare("VirtualParameters.IPTR069", {path: hourly, value: hourly});
declare("VirtualParameters.WlanPassword", {path: hourly, value: hourly});
declare("VirtualParameters.pppoeMac", {path: hourly, value: hourly});
declare("VirtualParameters.pppoePassword", {path: hourly, value: hourly});
declare("VirtualParameters.pppoeUsername", {path: hourly, value: hourly});
declare("VirtualParameters.pppoeUsername2", {path: hourly, value: hourly});
declare("VirtualParameters.getponmode", {path: minutes, value: minutes});
declare("VirtualParameters.PonMac", {path: hourly, value: hourly});
declare("VirtualParameters.getSerialNumber", {path: daily, value: daily});

// --- Virtual parameter repo ini (dipakai panel modern) ---
declare("VirtualParameters.PPPoEUsername", {path: hourly, value: hourly});
declare("VirtualParameters.WANIPAddress", {path: minutes, value: minutes});
declare("VirtualParameters.SSID", {path: hourly, value: hourly});
