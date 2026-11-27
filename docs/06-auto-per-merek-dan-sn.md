# GenieACS — Parameter Mengikuti Merek & Serial Number (SN) ONT

> Jawaban singkat: **BISA, dua-duanya.**
> - Mengikuti **merek/model**: provision membaca `DeviceInfo.Manufacturer` + `ModelName`
>   lebih dulu, lalu memilih indeks parameter yang sesuai merek itu.
> - Mengikuti **SN**: setiap ONT unik per SN. Konfigurasi per pelanggan (PPPoE, SSID,
>   paket) disimpan di luar GenieACS dengan kunci SN, lalu ditempelkan ke device
>   yang SN-nya cocok — lewat **Tags + NBI API (port 7557)**.
>
> Identitas device di GenieACS sendiri sudah berbasis SN:
> `Device ID = <OUI>-<ProductClass>-<SerialNumber>`,
> contoh pola: `00259E-HG6245D-48575443xxxxxxxx`. Jadi SN memang kunci utamanya.

---

## 1. Provision auto-deteksi merek (satu provision, bercabang di dalam)

Daripada banyak provision terpisah, satu provision ini membaca merek dulu,
baru memakai indeks WiFi 5 GHz yang benar untuk merek tersebut.

```js
// ===== genieacs provision: auto-brand =====
const now = Date.now(86400000); // cache 1 hari

function readOne(path) {
  let r = declare(path, {value: 1});
  for (let v of r) if (v.value && v.value[0] !== undefined) return String(v.value[0]);
  return "";
}

// --- 1) Baca identitas ONT dari parameter tree-nya sendiri ---
let mfr   = readOne("InternetGatewayDevice.DeviceInfo.Manufacturer"); // "ZTE", "Huawei...", "FiberHome..."
let model = readOne("InternetGatewayDevice.DeviceInfo.ModelName");    // "F670L", "HG6245D", ...
let sn    = readOne("InternetGatewayDevice.DeviceInfo.SerialNumber");
log("auto-brand: " + mfr + " / " + model + " / SN " + sn);

// --- 2) Tentukan indeks WLAN berdasarkan merek/model ---
let idx24 = 1;        // 2.4 GHz hampir selalu 1 di semua merek
let idx5g = 0;        // 0 = tidak ada / belum diketahui

let m = (mfr + " " + model).toLowerCase();
if (m.includes("zte")) {
  idx5g = 5;                                   // pola ZTE dual-band: SSID1 & SSID5
  if (model.toUpperCase().includes("F609")) idx5g = 0;  // F609 single band
} else if (m.includes("huawei")) {
  idx5g = 2;                                   // pola Huawei dual-band: 1 & 2
} else if (m.includes("fiberhome")) {
  idx5g = 2;                                   // pola FiberHome: 1 & 2
} else {
  idx5g = 0;  // merek belum dikenal: JANGAN menebak. Hanya set 2.4 GHz,
              // lalu tambahkan cabangnya setelah cek 1 unit merek itu.
}

// --- 3) PPPoE: wildcard, tidak peduli merek/indeks ---
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Username",
  {path: now, value: now}, {value: ext("tags", "pppoe_user")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Password",
  {path: now, value: now}, {value: ext("tags", "pppoe_pass")});

// --- 4) WiFi 2.4 GHz: semua merek ---
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx24 + ".SSID",
  {path: now, value: now}, {value: ext("tags", "ssid")});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx24 + ".KeyPassphrase",
  {path: now, value: now}, {value: ext("tags", "ssid_pass")});

// --- 5) WiFi 5 GHz: hanya bila indeks mereknya dikenal ---
if (idx5g > 0) {
  declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx5g + ".SSID",
    {path: now, value: now}, {value: ext("tags", "ssid5g")});
  declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration." + idx5g + ".KeyPassphrase",
    {path: now, value: now}, {value: ext("tags", "ssid5g_pass")});
}
```

Kelebihan pola ini dibanding preset per merek:
- ONT baru colok → inform pertama → mereknya terbaca → cabangnya otomatis benar.
- Tidak tergantung ejaan filter preset; logika perbandingannya `includes(...)` sehingga
  `ZTE`, `ZTE Corporation`, dll. sama-sama tertangkap.
- Merek baru cukup tambah satu cabang `else if` — setelah verifikasi indeksnya di 1 unit.

Kekurangannya: tetap harus ada sumber nilai per pelanggan (`pppoe_user`, `ssid`, dst).
Itulah peran SN di bagian 2.

---

## 2. Konfigurasi per SN — pola yang direkomendasikan

### Alur
```
1. Teknisi/pelanggan dicatat di panel kamu:  SN  →  PPPoE user/pass, SSID, paket
2. ONT colok & inform ke GenieACS  →  device muncul dengan Device ID berakhiran SN itu
3. Panel / skrip kecil memanggil NBI GenieACS (http://<VPS>:7557):
   cari device berdasarkan SN, lalu pasang Tags berisi konfigurasi pelanggan itu
4. Provision auto-brand di atas membaca Tags → set PPPoE + WiFi sesuai merek ONT itu
5. Selesai: ONT pelanggan A (ZTE) dan pelanggan B (Huawei) dapat konfigurasi
   masing-masing, dari satu provision yang sama.
```

### Contoh: cari device by SN & pasang tags lewat NBI (curl)
```bash
# Cari device yang Device ID-nya berakhiran SN ini
SN="ZTEGC1234567"
curl -s "http://127.0.0.1:7557/devices/?query=%7B%22_id%22%3A%7B%22%24regex%22%3A%22${SN}%24%22%7D%7D&projection=_id"

# Pasang / ubah tags pada device (ganti DEVICE_ID dengan hasil di atas, URL-encode)
curl -X PUT "http://127.0.0.1:7557/devices/<DEVICE_ID>/tags/pppoe_user"   -d '"user@isp"'
curl -X PUT "http://127.0.0.1:7557/devices/<DEVICE_ID>/tags/pppoe_pass"   -d '"rahasia123"'
curl -X PUT "http://127.0.0.1:7557/devices/<DEVICE_ID>/tags/ssid"         -d '"WiFi-PelangganA"'
curl -X PUT "http://127.0.0.1:7557/devices/<DEVICE_ID>/tags/ssid_pass"    -d '"passwordwifi"'
```
> Bentuk persis endpoint tags bisa sedikit beda antar versi GenieACS (1.1/1.2) —
> verifikasi sekali di instalasi kamu lewat UI/API docs versimu. Prinsipnya tetap sama:
> **SN adalah kunci pencarian, Tags adalah wadah konfigurasinya.**
>
> Alternatif tanpa tags: provision memanggil `ext()` ke skrip ekstensi GenieACS
> yang membaca database/JSON pemetaan SN → konfigurasi. Lebih otomatis, tapi butuh
> menulis & memelihara skrip ekstensi di server (`genieacs-ext`). Untuk skala lokal,
> pola Tags + panel biasanya lebih mudah dirawat — dan panelnya sudah kamu punya.

### Tabel pemetaan di panel (yang perlu kamu simpan)
| Kolom | Contoh | Dipakai untuk |
|---|---|---|
| `sn` (kunci utama) | ZTEGC1234567 | Mencari device di GenieACS |
| `nama_pelanggan` | Budi — Jl. … | Identitas di panel |
| `pppoe_user` / `pppoe_pass` | budi@isp / ••• | Tag → provision PPPoE |
| `ssid` / `ssid_pass` | WiFiBudi / ••• | Tag → provision WiFi 2.4G |
| `ssid5g` / `ssid5g_pass` | WiFiBudi_5G / ••• | Tag → provision WiFi 5G |
| `paket` | 20 Mbps | Tag tambahan bila mau beda profil per paket |

---

## 3. Apa yang mengikuti apa — ringkasan

| Yang dibedakan | Mekanisme di GenieACS | Contoh |
|---|---|---|
| **Merek** | Provision membaca `DeviceInfo.Manufacturer` lalu bercabang | ZTE → indeks 5G = 5 |
| **Model** | Provision membaca `DeviceInfo.ModelName` / Device ID (ProductClass) | F609 → tanpa 5G; F670L → dengan 5G |
| **Firmware / model data** | Akar parameter yang terbaca: `InternetGatewayDevice` vs `Device` | TR-098 vs TR-181 → provision kembaran |
| **Pelanggan (per SN)** | Tags yang dipasang via NBI dengan pencarian SN, dibaca provision via `ext("tags", ...)` | SN A → PPPoE & SSID milik pelanggan A |
| **Grup/area/paket** | Tag tambahan + Preset dengan precondition tag | Tag `area-barat` → profil khusus area itu |

## 4. Batasan yang tetap ada (jujur)

- Auto-deteksi hanya sebaik data yang dilaporkan ONT. Ada firmware murah yang
  Manufacturer/ModelName-nya kosong atau generik — untuk model seperti itu,
  fallback-nya adalah tag manual per batch saat pemasangan.
- Indeks per merek di kode di atas adalah pola umum lapangan; cabang untuk model
  baru tetap ditambah **setelah** verifikasi 1 unit, bukan sebelumnya.
- SN harus dicatat dengan benar saat pemasangan (foto label ONT adalah cara
  paling anti-salah-ketik). Tanpa SN yang benar, pemetaan per pelanggan tidak jalan —
  ini proses lapangan, bukan keterbatasan GenieACS.

---
*Pola ini membuat GenieACS bekerja seperti ACS komersial: satu sistem, banyak merek,
konfigurasi mengikuti identitas perangkat dan pemiliknya — bukan satu template untuk semua.*
