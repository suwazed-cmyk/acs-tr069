# GenieACS — Parameter Lengkap & Rekomendasi Provisioning ONU/ONT

> Panduan praktis untuk ISP/FTTH (konteks: OLT C-Data, GenieACS, panel ACS + Customer Portal).
> Prinsip penting: **tidak ada daftar parameter yang 100% sama untuk semua ONU.**
> Yang membedakan: (1) model data **TR-098 vs TR-181**, (2) merek/model ONU, (3) nomor indeks `{i}`.
> Karena itu cara pakainya: pakai tabel ini sebagai peta, lalu **verifikasi di parameter tree ONU kamu sendiri**
> (GenieACS UI → Devices → pilih device → tab Parameters → Refresh).

---

## 1. Kenali dulu model data ONU kamu

| Ciri | TR-098 (lama, paling umum di ONU FTTH Indonesia) | TR-181 (baru) |
|---|---|---|
| Akar parameter | `InternetGatewayDevice.` | `Device.` |
| Contoh identitas | `InternetGatewayDevice.DeviceInfo.Manufacturer` | `Device.DeviceInfo.Manufacturer` |
| Contoh WiFi | `InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID` | `Device.WiFi.SSID.1.SSID` |
| ONU umum | ZTE F609/F660/F670L lama, Huawei HG8245/HG6245D, FiberHome HG6243C, Nokia lama | ZTE F670L firmware baru, Huawei OptiXstar, perangkat WiFi 6 |
| Cara cek | Buka 1 device yang sudah inform → lihat akar parameternya | Sama |

**Aturan indeks (sering jadi sumber gagal provision):**
- `{i}` itu wildcard — di provision GenieACS tulis dengan `*` atau indeks pasti setelah dicek.
- WLANConfiguration: umumnya `1` = WiFi 2.4 GHz. Untuk 5 GHz bisa `2`, `5`, atau `9` — **beda merek beda nomor, wajib cek di tree.**
- WANConnectionDevice / WANPPPConnection: umumnya indeks `1`, tapi ONU dengan banyak WAN profile (TR069 + Internet + VoIP) bisa di `2` atau `3`.

---

## 2. Parameter identitas & status device (read-only, untuk monitoring)

### TR-098
```
InternetGatewayDevice.DeviceInfo.Manufacturer
InternetGatewayDevice.DeviceInfo.ManufacturerOUI
InternetGatewayDevice.DeviceInfo.ModelName
InternetGatewayDevice.DeviceInfo.SerialNumber
InternetGatewayDevice.DeviceInfo.HardwareVersion
InternetGatewayDevice.DeviceInfo.SoftwareVersion
InternetGatewayDevice.DeviceInfo.DeviceStatus
InternetGatewayDevice.DeviceInfo.UpTime
InternetGatewayDevice.DeviceInfo.FirstUseDate
InternetGatewayDevice.DeviceInfo.Description
InternetGatewayDevice.DeviceInfo.ProductClass
```

### TR-181
```
Device.DeviceInfo.Manufacturer
Device.DeviceInfo.ManufacturerOUI
Device.DeviceInfo.ModelName
Device.DeviceInfo.SerialNumber
Device.DeviceInfo.HardwareVersion
Device.DeviceInfo.SoftwareVersion
Device.DeviceInfo.UpTime
Device.DeviceInfo.DeviceStatus
```

### Virtual Parameter bawaan yang disarankan selalu dibuat
`SerialNumber`, `MacAddress` (dari `WANDevice.*.WANConnectionDevice.*.WAN*Connection.*.MACAddress` atau LAN), `ProductClass`, `SoftwareVersion`, `IPAddress` (WAN IP aktif). Lihat contoh kode di bagian 8.

---

## 3. Management Server / TR-069 (jantungnya GenieACS)

### TR-098
```
InternetGatewayDevice.ManagementServer.URL
InternetGatewayDevice.ManagementServer.Username
InternetGatewayDevice.ManagementServer.Password
InternetGatewayDevice.ManagementServer.ConnectionRequestUsername
InternetGatewayDevice.ManagementServer.ConnectionRequestPassword
InternetGatewayDevice.ManagementServer.PeriodicInformEnable
InternetGatewayDevice.ManagementServer.PeriodicInformInterval
InternetGatewayDevice.ManagementServer.ParameterKey
```

### TR-181
```
Device.ManagementServer.URL
Device.ManagementServer.Username
Device.ManagementServer.Password
Device.ManagementServer.ConnectionRequestUsername
Device.ManagementServer.ConnectionRequestPassword
Device.ManagementServer.PeriodicInformEnable
Device.ManagementServer.PeriodicInformInterval
```

### Rekomendasi nilai
| Parameter | Rekomendasi | Alasan |
|---|---|---|
| `PeriodicInformEnable` | `true` | Wajib, tanpa ini ONU tidak lapor berkala |
| `PeriodicInformInterval` | **300** (< 500 ONU) · **600–900** (500–5.000 ONU) · **1800** (> 5.000 ONU) | Terlalu kecil = CWMP banjir & VPS berat; terlalu besar = data basi |
| `URL` | `http://<IP-atau-domain-ACS>:7547/` | Port CWMP GenieACS = 7547. Pakai domain bila IP VPS bisa berubah |
| Username/Password ACS | Samakan semua ONU, **jangan** default pabrik | Keamanan; pisahkan dari Connection Request |
| ConnectionRequest Username/Password | Beda dari yang di atas | Dipakai ACS untuk "memanggil" ONU (reboot/refresh instan) |

> Catatan FTTH: URL TR-069 biasanya juga di-set dari OLT via OMCI (profile TR069 di OLT C-Data).
> Set dari dua tempat boleh, tapi pastikan nilainya sama agar tidak saling menimpa.

---

## 4. WAN & PPPoE (parameter yang paling sering dipakai provision)

### TR-098 — PPPoE
```
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.Enable
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.ConnectionType        (IP_Routed)
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.NATEnabled             (true)
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.Username
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.Password
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.ConnectionStatus       (Connected = sukses)
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.ExternalIPAddress
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.DefaultGateway
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.DNSServers
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.MACAddress
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.Uptime
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANPPPConnection.{i}.Name                   (mis. 1_INTERNET_R_VID_xxx)
```

### TR-098 — DHCP/IPoE (bila tidak pakai PPPoE)
```
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANIPConnection.{i}.Enable
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANIPConnection.{i}.AddressingType   (DHCP / Static)
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANIPConnection.{i}.ExternalIPAddress
InternetGatewayDevice.WANDevice.1.WANConnectionDevice.{i}.WANIPConnection.{i}.NATEnabled
```

### TR-181 — ringkas
```
Device.PPP.Interface.{i}.Enable
Device.PPP.Interface.{i}.Username
Device.PPP.Interface.{i}.Password
Device.PPP.Interface.{i}.ConnectionStatus
Device.IP.Interface.{i}.IPv4Address.1.IPAddress
Device.DNS.Client.Server.1.DNSServer
Device.Routing.Router.1.IPv4Forwarding.{i}.GatewayIPAddress
```

### Yang TIDAK selalu bisa lewat TR-069
- **VLAN WAN & binding port** — di banyak ONU (ZTE/Huawei/FiberHome) lebih andal di-set lewat **OMCI dari OLT** atau web ONU. Sebagian merek membuka `...WANPPPConnection.{i}.X_*VLAN*` (parameter vendor `X_`), cek di tree.
- Service list / WAN Name sering read-only dari ACS.

---

## 5. WiFi 2.4 GHz & 5 GHz

### TR-098
```
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.Enable
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.SSID
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.BeaconType                    (11i = WPA2)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.IEEE11iEncryptionModes        (AESEncryption)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.IEEE11iAuthenticationMode     (PSKAuthentication)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.KeyPassphrase                 (password WiFi — paling umum)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.PreSharedKey.1.PreSharedKey   (alternatif bila KeyPassphrase tidak ada)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.Channel                     (0 = auto; 2.4G: 1/6/11)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.AutoChannelEnable
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.SSIDAdvertisementEnabled      (true = SSID tampil)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.TotalAssociations             (jumlah user WiFi aktif)
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.AssociatedDevice.{j}.AssociatedDeviceMACAddress
InternetGatewayDevice.LANDevice.1.WLANConfiguration.{i}.AssociatedDevice.{j}.AssociatedDeviceIPAddress
```

### TR-181
```
Device.WiFi.Radio.{i}.Enable
Device.WiFi.Radio.{i}.OperatingFrequencyBand        (2.4GHz / 5GHz)
Device.WiFi.Radio.{i}.Channel
Device.WiFi.Radio.{i}.AutoChannelEnable
Device.WiFi.SSID.{i}.Enable
Device.WiFi.SSID.{i}.SSID
Device.WiFi.AccessPoint.{i}.Security.ModeEnabled    (WPA2-Personal)
Device.WiFi.AccessPoint.{i}.Security.KeyPassphrase
Device.WiFi.AccessPoint.{i}.SSIDAdvertisementEnabled
```

### Rekomendasi WiFi
- Password minimal 8 karakter; mode **WPA2-AES saja** (matikan TKIP/WEP) kecuali ada HP lama pelanggan.
- Channel 2.4 GHz: **Auto** untuk area renggang; area padat: survei lalu kunci ke 1/6/11.
- SSID 5 GHz beri akhiran `_5G` agar pelanggan tidak bingung.
- Ganti SSID/password lewat **Tags per device** (lihat provision di bagian 7), jangan satu password untuk semua pelanggan.

---

## 6. LAN, DHCP & perangkat terhubung

```
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.DHCPServerEnable
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.MinAddress          (mis. 192.168.1.2)
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.MaxAddress          (mis. 192.168.1.254)
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.SubnetMask
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.DHCPLeaseTime       (86400 = 1 hari)
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.IPInterface.1.IPAddress        (IP LAN ONU, mis. 192.168.1.1)
InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.IPInterface.1.IPSubnetMask

InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries
InternetGatewayDevice.LANDevice.1.Hosts.Host.{i}.HostName
InternetGatewayDevice.LANDevice.1.Hosts.Host.{i}.MACAddress
InternetGatewayDevice.LANDevice.1.Hosts.Host.{i}.IPAddress
InternetGatewayDevice.LANDevice.1.Hosts.Host.{i}.InterfaceType                (Ethernet / 802.11)
InternetGatewayDevice.LANDevice.1.Hosts.Host.{i}.Active
```
TR-181 setara: `Device.DHCPv4.Server.Pool.1.*` dan `Device.Hosts.Host.{i}.*`.

---

## 7. Info optik / redaman (yang paling dicari, tapi paling tidak standar)

Tidak ada parameter standar TR-098 untuk Rx Power ONU. Pilihan yang ada:

| Jalur | Parameter / cara |
|---|---|
| **TR-181 (bila didukung)** | `Device.Optical.Interface.1.OpticalSignalLevel` · `Device.Optical.Interface.1.TransmitOpticalLevel` · `Device.Optical.Interface.1.LowerOpticalThreshold` · `Device.Optical.Interface.1.Stats.*` |
| **Vendor `X_` (ZTE/Huawei/FiberHome)** | Cari di parameter tree dengan kata kunci `Optical`, `RxPower`, `PON`, `Signal` — namanya beda tiap firmware, contoh pola: `InternetGatewayDevice.WANDevice.1.X_*PON*.RxPower` |
| **Paling andal untuk C-Data** | Ambil dari **OLT via panel OLT kamu** (RX/TX per ONU sudah ada di sana) — jangan paksa dari GenieACS bila tree ONU tidak menyediakannya |

Rekomendasi: untuk redaman, jadikan OLT sumber utama; GenieACS untuk konfigurasi & status WAN/WiFi.

---

## 8. Remote access, admin & aksi

```
# Reboot & factory reset bukan parameter — pakai tombol/task di GenieACS UI
# (Devices → device → Reboot / Factory Reset), atau API tasks.

# Password admin web ONU (vendor-specific, contoh pola Huawei/ZTE):
InternetGatewayDevice.UserInterface.1.User.1.Username
InternetGatewayDevice.UserInterface.1.User.1.Password
InternetGatewayDevice.X_*.UserInfo.*        (cek di tree merek kamu)

# Remote management / Telnet / SSH (vendor-specific, hati-hati keamanan):
InternetGatewayDevice.DeviceConfig.* 
InternetGatewayDevice.Services.X_*Telnet*
```
Rekomendasi: **matikan akses WAN ke web/telnet ONU** untuk pelanggan; kelola hanya lewat TR-069 + OLT.

---

## 9. Provision rekomendasi (GenieACS → Admin → Provisions)

### a) Provision `default` — refresh data penting tiap inform
```js
// Refresh identitas + WAN + WiFi tiap device inform (ringan, tidak set apa pun)
declare("InternetGatewayDevice.DeviceInfo.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ConnectionStatus", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSID", {path: Date.now()});
```

### b) Provision `bootstrap` — set TR-069 + PPPoE + WiFi dari Tags
Buat Tags per device di GenieACS UI: `pppoe_user`, `pppoe_pass`, `ssid`, `ssid_pass`, `ssid5g`, `ssid5g_pass`.
```js
const now = Date.now(86400000); // cache 1 hari agar tidak set berulang tiap inform

// Management Server
declare("InternetGatewayDevice.ManagementServer.PeriodicInformEnable",  {path: now, value: now}, {value: true});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformInterval",{path: now, value: now}, {value: 600});
declare("InternetGatewayDevice.ManagementServer.URL",                 {path: now, value: now}, {value: "http://ACS_DOMAIN:7547/"});

// PPPoE dari tag (sesuaikan indeks WANPPPConnection dengan tree ONU kamu)
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.1.WANPPPConnection.1.Username",
  {path: now, value: now}, {value: ext("tags", "pppoe_user")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.1.WANPPPConnection.1.Password",
  {path: now, value: now}, {value: ext("tags", "pppoe_pass")});

// WiFi 2.4 GHz (indeks 1) — sesuaikan indeks 5 GHz dengan merek kamu
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID",
  {path: now, value: now}, {value: ext("tags", "ssid")});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.KeyPassphrase",
  {path: now, value: now}, {value: ext("tags", "ssid_pass")});
```
> `ext("tags", ...)` membutuhkan ekstensi/penyesuaian di instalasi GenieACS tertentu;
> alternatif paling sederhana & stabil untuk pemula: buat **satu provision per paket/area**
> dengan nilai PPPoE/SSID ditulis langsung, atau set PPPoE per device lewat API/UI panel kamu.

### c) Preset rekomendasi
| Preset | Weight | Events | Provision | Fungsi |
|---|---|---|---|---|
| `bootstrap` | 0 | `0 BOOTSTRAP` | bootstrap | Konfigurasi awal saat ONU pertama kali kenal ACS |
| `default` | 10 | (kosong = tiap inform) | default | Refresh parameter monitoring |
| `periodic-check` | 20 | `2 PERIODIC` | default | Cadangan bila bootstrap tidak dipakai |

---

## 10. Virtual Parameters rekomendasi (Admin → Virtual Parameters)

```js
// ---- PPPoEUsername
let m = declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.Username", {value: 1});
if (m.size) for (let p of m) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["", "xsd:string"]};

// ---- WANIPAddress
let m2 = declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {value: 1});
if (m2.size) for (let p of m2) if (p.value[0]) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["0.0.0.0", "xsd:string"]};

// ---- SSID (2.4 GHz)
let m3 = declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID", {value: 1});
if (m3.size) for (let p of m3) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["", "xsd:string"]};
```
Virtual parameter ini yang kemudian ditampilkan sebagai kolom di daftar Devices dan dipakai panel/Customer Portal.

---

## 11. Checklist jalan pertama kali

1. GenieACS services aktif: `genieacs-cwmp` (7547), `genieacs-nbi` (7557), `genieacs-fs` (7567), `genieacs-ui` (3000), MongoDB aktif.
2. Firewall VPS: buka 7547 (CWMP) untuk ONU; 3000/7557 batasi hanya IP kamu/panel (jangan publik terbuka).
3. Di OLT: buat profile TR069 mengarah ke URL ACS; pastikan VLAN manajemen ONU bisa route ke VPS (atau via VPN ZeroTier seperti setup kamu).
4. Colok 1 ONU uji → cek di UI: inform masuk, serial & model terbaca.
5. Buka tab Parameters ONU uji → **catat indeks WAN & WLAN yang sebenarnya** → sesuaikan provision.
6. Terapkan preset bootstrap ke ONU uji saja dulu → reboot → verifikasi PPPoE Connected + WiFi berubah.
7. Baru rollout massal per batch (mis. 20 ONU), pantau log CWMP.

## 12. Troubleshooting cepat

| Gejala | Penyebab paling umum | Cek |
|---|---|---|
| ONU tidak inform sama sekali | URL ACS salah / VLAN mgmt tidak route / port 7547 tertutup | Ping & curl dari jaringan ONU ke VPS:7547; cek profile TR069 di OLT |
| Inform masuk tapi provision tidak jalan | Indeks `{i}` salah / preset event tidak cocok / parameter read-only di merek itu | Tab Parameters device; log `genieacs-cwmp` |
| PPPoE tidak Connected setelah set | Username/password salah, VLAN WAN belum ada (urusan OMCI/OLT), MAC terikat di BRAS | ConnectionStatus & ExternalIPAddress; cek di Mikrotik/BRAS |
| WiFi tidak berubah | Salah indeks WLAN / password < 8 char / pakai PreSharedKey bukan KeyPassphrase | Coba kedua parameter password; cek indeks 5 GHz terpisah |
| CWMP lambat / VPS CPU tinggi | PeriodicInformInterval terlalu kecil untuk jumlah ONU | Naikkan ke 600–1800; kurangi refresh di provision default |
| Parameter yang dicari tidak ada | Memang tidak diekspos firmware ONU itu | Cari kata kunci di tree; pakai jalur OLT/OMCI sebagai cadangan |

---
*Catatan: sesuaikan `ACS_DOMAIN`, indeks WAN/WLAN, dan jalur TR-181/TR-098 dengan merek & firmware ONU yang kamu pakai — satu provision untuk semua merek hampir selalu perlu penyesuaian indeks.*
