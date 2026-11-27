// Provision: readonly-refresh — mode manual / baca saja.
// Semua declare di sini TANPA {value: ...}, artinya GenieACS hanya MEMBACA
// nilai terbaru dari ONT (refresh), tidak pernah menulis/mengubah apa pun.
// Perubahan konfigurasi hanya terjadi bila admin mengedit parameter
// secara manual di UI GenieACS (Devices -> parameter -> edit) atau via task NBI.
declare("InternetGatewayDevice.DeviceInfo.*", {path: Date.now()});
declare("InternetGatewayDevice.ManagementServer.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANIPConnection.*", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.*", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.Hosts.Host.*", {path: Date.now()});
