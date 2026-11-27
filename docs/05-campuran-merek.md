# GenieACS — Provision Pack untuk ONU Campuran Beberapa Merek

> Lanjutan dari `genieacs-parameter-lengkap-rekomendasi.md`, khusus kondisi lapangan:
> **ZTE + Huawei + FiberHome (+ merek lain) dalam satu GenieACS.**
>
> Kesimpulan utama: **jangan pakai 1 provision yang memaksa indeks yang sama ke semua merek.**
> Yang benar adalah 3 lapis di bawah ini.

---

## Strategi 3 lapis

| Lapis | Nama | Dipasang ke | Isi | Risiko |
|---|---|---|---|---|
| 1 | `universal` | Semua device, tiap inform | Refresh parameter monitoring + set ManagementServer (URL, PeriodicInform) — semua pakai **wildcard `*`**, tanpa indeks pasti | Aman, hampir tidak pernah gagal beda merek |
| 2 | `pppoe-universal` | Semua device, saat BOOTSTRAP saja | Set PPPoE Username/Password pakai wildcard ke semua `WANPPPConnection` | Umumnya aman karena ONU FTTH biasanya hanya punya **1** profile PPP Internet — tetap cek merek yang punya >1 profile PPP |
| 3 | `wifi-<merek>` | Per merek/model, via Preset terpisah | Set SSID + password WiFi 2.4 GHz dan 5 GHz dengan **indeks spesifik merek itu** | Wajib dipisah — indeks 5 GHz adalah yang paling beda antar merek |

Kenapa WiFi tidak bisa universal? Karena:
- Password 2.4 dan 5 GHz biasanya mau dibedakan (atau SSID 5G diberi akhiran `_5G`).
- Wildcard akan menulis nilai yang sama ke semua SSID sekaligus — termasuk SSID TR069/guest bila ada.

---

## Lapis 1 — Provision `universal` (aman semua merek)

```js
// Refresh monitoring — wildcard, tidak peduli TR-098 indeks berapa pun
declare("InternetGatewayDevice.DeviceInfo.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ConnectionStatus", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSID", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.Hosts.Host.*", {path: Date.now()});

// Management Server — path ini sama di semua merek TR-098
const now = Date.now(86400000);
declare("InternetGatewayDevice.ManagementServer.PeriodicInformEnable",   {path: now, value: now}, {value: true});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformInterval", {path: now, value: now}, {value: 600});
declare("InternetGatewayDevice.ManagementServer.URL",                    {path: now, value: now}, {value: "http://ACS_DOMAIN:7547/"});
```
Untuk ONU TR-181 (`Device.*`), buat provision kembarannya bernama `universal-tr181` dengan akar `Device.` — jangan dicampur dalam satu provision, karena `declare` ke path yang tidak ada di device akan menghasilkan fault dan menghentikan provision berikutnya.

**Cara memilah TR-098 vs TR-181 tanpa menebak:** lihat 1 device per model di tab Parameters. Akarnya `InternetGatewayDevice` atau `Device` — itu penentunya, bukan mereknya. Model yang sama bisa beda model data di firmware berbeda.

---

## Lapis 2 — Provision `pppoe-universal`

```js
const now = Date.now(86400000);
// Wildcard di WANConnectionDevice dan WANPPPConnection:
// indeks 1, 2, atau 3 semua kena — ini yang membuat PPPoE bisa universal.
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Username",
  {path: now, value: now}, {value: ext("tags", "pppoe_user")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.Password",
  {path: now, value: now}, {value: ext("tags", "pppoe_pass")});
declare("InternetGatewayDevice.WANDevice.1.WANConnectionDevice.*.WANPPPConnection.*.NATEnabled",
  {path: now, value: now}, {value: true});
```
Catatan jujur soal `ext("tags", ...)`:
- Butuh dukungan ekstensi tags di instalasi GenieACS kamu. Bila tidak tersedia, pola yang paling stabil untuk pemula campuran merek adalah: **PPPoE di-set per pelanggan lewat panel/API** (Customer Portal / ACS Panel kamu memang untuk itu), dan provision di GenieACS hanya mengurus Lapis 1 + WiFi.
- Jangan tulis satu username PPPoE yang sama untuk semua pelanggan di dalam provision.

**Pengecualian yang harus dicek per merek:** bila sebuah model punya profile PPP kedua (mis. untuk VoIP/IPTV dengan PPP), wildcard di atas akan menimpa profile itu juga. Cek di tree: kalau `WANPPPConnection` muncul lebih dari 1 dan Name-nya bukan INTERNET, model itu pindahkan ke provision per-merek (Lapis 3 sekalian).

---

## Lapis 3 — Tabel indeks WiFi per merek (titik kritisnya)

> Nilai di bawah adalah yang **umum ditemukan di lapangan Indonesia**, BUKAN jaminan.
> Firmware berbeda bisa menggeser indeks. **Wajib verifikasi pada 1 unit per model**
> sebelum rollout: buka device → Parameters → cari `WLANConfiguration` → catat indeks
> yang SSID-nya adalah WiFi 2.4 dan mana yang 5 GHz, lalu cocokkan ke tabel ini.

| Merek / model umum | 2.4 GHz | 5 GHz | Catatan |
|---|---|---|---|
| ZTE F609 / F660 | `WLANConfiguration.1` | — (single band) | Paling sederhana; hanya 1 SSID |
| ZTE F670L | `WLANConfiguration.1` | `WLANConfiguration.5` | Pola ZTE dual-band: SSID1 & SSID5 |
| ZTE F609L / F670 (varian lain) | `WLANConfiguration.1` | `WLANConfiguration.5` | Cek ulang, ada varian yang 5G di indeks 2 |
| Huawei HG8245H / HG8245Q2 | `WLANConfiguration.1` | `WLANConfiguration.2` (Q2) / — (H) | HG8245H single band |
| Huawei HG6245D | `WLANConfiguration.1` | `WLANConfiguration.2` | Ada firmware yang memakai pola 1 & 5 — verifikasi |
| FiberHome HG6243C | `WLANConfiguration.1` | `WLANConfiguration.2` | Umumnya berurutan 1, 2 |
| FiberHome HG6145F / HG6245N | `WLANConfiguration.1` | `WLANConfiguration.2` | Sama, verifikasi per firmware |
| Nokia G-240W / sejenis | `WLANConfiguration.1` | `WLANConfiguration.2` | Sebagian firmware Nokia berbasis TR-181 |
| Merek lain (Totolink, Raisecom, dll.) | `WLANConfiguration.1` | **isi setelah cek tree** | Jangan menebak indeks 5G |

Parameter password: coba `KeyPassphrase` dulu; bila di tree tidak ada, pakai
`PreSharedKey.1.PreSharedKey` pada indeks yang sama.

### Contoh provision per merek — `wifi-zte-f670l`
```js
const now = Date.now(86400000);
// 2.4 GHz — indeks 1
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID",
  {path: now, value: now}, {value: ext("tags", "ssid")});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.KeyPassphrase",
  {path: now, value: now}, {value: ext("tags", "ssid_pass")});
// 5 GHz — indeks 5 khusus ZTE dual-band
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.5.SSID",
  {path: now, value: now}, {value: ext("tags", "ssid5g")});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.5.KeyPassphrase",
  {path: now, value: now}, {value: ext("tags", "ssid5g_pass")});
```
Untuk Huawei/FiberHome, salin pola yang sama dan **ganti hanya angka indeks 5 GHz-nya** (umumnya `2`). Nama provision: `wifi-huawei`, `wifi-fiberhome`, dst.

---

## Preset yang dipasang (Admin → Presets)

| Preset | Events | Provision | Filter / precondition |
|---|---|---|---|
| `01-universal` | (tiap inform) | `universal` | Semua device TR-098 |
| `01-universal-tr181` | (tiap inform) | `universal-tr181` | Semua device TR-181 |
| `02-pppoe` | `0 BOOTSTRAP` | `pppoe-universal` | Semua, kecuali model multi-PPP |
| `03-wifi-zte` | `0 BOOTSTRAP` | `wifi-zte-f670l` | Manufacturer/Model ZTE |
| `03-wifi-huawei` | `0 BOOTSTRAP` | `wifi-huawei` | Manufacturer/Model Huawei |
| `03-wifi-fiberhome` | `0 BOOTSTRAP` | `wifi-fiberhome` | Manufacturer/Model FiberHome |

Cara filter per merek yang paling tidak rapuh di GenieACS:
1. **Tags manual per batch** — saat pertama device masuk, beri tag merek/model (mis. `zte-f670l`). Preset memakai precondition tag itu. Sekali tag, seterusnya stabil walau firmware berubah.
2. **Filter Device ID** — `Device ID` di GenieACS berisi OUI + ProductClass + Serial; bisa dipakai sebagai filter preset bila versi GenieACS kamu mendukung precondition query di field itu.
3. Hindari filter hanya dari `Manufacturer` string — penulisannya beda antar firmware (`ZTE`, `ZTE Corporation`, `Huawei Technologies Co., Ltd`, dll.) dan gampang meleset.

---

## Protokol uji sebelum rollout massal (campuran merek = wajib)

1. Ambil **1 unit per model** yang kamu punya. Colok ke ACS.
2. Untuk tiap unit, isi tabel verifikasi ini dari tab Parameters-nya:

   | Model | Akar (IGD/Device) | Indeks 2.4G | Indeks 5G | Indeks WANPPP Internet | Jumlah WANPPP | Password pakai KeyPassphrase? |
   |---|---|---|---|---|---|---|
   | contoh: ZTE F670L | IGD | 1 | 5 | 1 | 1 | Ya |
   | … (isi per model kamu) | | | | | | |

3. Beri tag merek/model + tag PPPoE/SSID pada unit uji saja.
4. Trigger BOOTSTRAP (factory reset unit uji, atau hapus device dari GenieACS lalu biarkan inform) → cek: PPPoE `ConnectionStatus = Connected`, SSID berubah, inform interval 600.
5. Model yang lolos → aktifkan preset mereknya. Model yang gagal → **jangan rollout**, sesuaikan indeksnya dari tabel verifikasi, ulangi langkah 4 pada unit uji itu saja.
6. Rollout per batch ±20 ONU per model, pantau fault di Admin → Faults setelah tiap batch.

## Kesalahan yang paling sering terjadi di jaringan campuran merek

- Satu provision berisi indeks 5 GHz untuk semua → separuh ONU fault, provision berhenti di tengah, PPPoE ikut tidak ter-set (karena fault menghentikan eksekusi berikutnya). **Urutan aman: PPPoE dulu (wildcard), WiFi terakhir dan terpisah per merek.**
- Mencampur path TR-098 dan TR-181 dalam satu provision → fault di device yang tidak punya path itu.
- Mengira provision gagal padahal device belum BOOTSTRAP — ganti SSID manual di web ONU tidak memicu event BOOTSTRAP; pakai tombol **Summon / Refresh** atau tunggu inform berikutnya sesuai event preset.
- Menyalin provision dari internet tanpa mengganti indeks — sumbernya memakai merek/firmware yang berbeda dari milikmu.

---
*Isi tabel verifikasi di langkah uji dengan model persis yang kamu pegang, lalu provision per merek tinggal menyalin pola di file ini dan mengganti indeksnya.*
