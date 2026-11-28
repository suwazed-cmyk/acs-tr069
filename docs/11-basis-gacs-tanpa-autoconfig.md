# Basis GACS (safrinnetwork) — Tanpa Autoconfig

Mulai revisi ini, bagian **parameter tampilan & virtual parameter** repo ini
mengikuti paket komunitas **GACS** (`safrinnetwork/GACS-Ubuntu-22.04`, yang
sendiri bersumber dari alijayanet, beryindo, dan R-Tech) karena paket itu
sudah teruji lapangan di ONT campuran merek Indonesia. Bagian
**autoconfig-nya sengaja TIDAK diambil** — mode final repo ini tetap:
push TR-069 sekali di bootstrap, setelah itu semua manual.

## Diambil dari GACS

| Bagian | Bentuk di repo ini |
|---|---|
| Seluruh konfigurasi UI resmi (3.887 entri: `ui.index`, `ui.filters`, `ui.device`, `ui.overview`, `ui.fontSize`, `ui.pageSize`, + 2 nilai `cwmp.*`) | `install/gacs-config.json`, di-upsert importer ke koleksi `config` |
| 19 virtual parameter (RXPower multi-vendor, gettemp, getponmode, activedevices, pppoeIP, pppoeUsername/2, IPTR069, PonMac, getSerialNumber, uptime, kredensial web ONT, dll.) | `virtual-parameters/gacs/*.js`, di-upsert importer |

Kolom Devices bawaan GACS antara lain: Status, PON, ID (user PPPoE), SSID,
Active devices, **RX power**, Temp, Uptime, IP PPPoE, IP WAN/TR-069, SN ONT,
MAC, Product class, Reg Time, Komunikasi Terakhir.

Catatan: lima VP GACS menampilkan kredensial web ONT (WlanPassword,
pppoePassword, superAdmin, superPassword, userPassword) — sama seperti
paket aslinya. Bila tidak ingin ditampilkan, hapus dari
Admin → Virtual Parameters setelah import; tidak ada yang bergantung padanya
kecuali kolom/tampilan device GACS.

## TIDAK diambil dari GACS (di sinilah autoconfig mereka)

- Provision `default` — men-set banyak parameter di ONT pada setiap inform
  (termasuk mengubah remote web login & ACL FiberHome berdasarkan uptime).
- Provision `inform` — berisi URL ACS & kredensial milik pemilik repo asal
  yang ter-hardcode.
- Preset-preset GACS (struktur 3 preset mereka).
- `Provision_Auto_Ganti_Nama_Wifi.txt` — mengganti semua SSID jadi `ACS_AUTO`.
- Skrip instalasi Docker/ZeroTier mereka.

## Tetap milik repo ini

- Installer satu perintah non-interaktif + perbaikan `GENIEACS_UI_JWT_SECRET`.
- Provision `tr069-only` (bootstrap: hanya kolom TR-069, URL tidak ditimpa)
  dan `readonly-refresh` (hanya membaca; kini juga men-declare
  `VirtualParameters.*` agar VP GACS terhitung tiap inform).
- Preset `tr069-bootstrap` + `readonly`.
- Panel modern terpisah (proyek sendiri, di luar repo ini).
- Susunan kolom daftar perangkat mengikuti desain referensi user
  (2026-11-28): Tag, Action, SN ONT, Status, TIPE, ID, SSID, Client,
  RX (dBm), TX (dBm), Suhu (°C), Uptime, IP PPPoE, IP TR-069, MAC,
  Last Inform. Importer memetakan ulang nomor slot `ui.index.*` dari
  set GACS, membuang kolom PON & Reg Time dari daftar (tetap ada di
  halaman detail), dan membangun ulang seluruh `ui.index.*` di
  database (hapus lalu tulis) agar doc sisa penomoran lama — termasuk
  warisan config pra-GACS yang membuat kolom Status menampilkan
  tipe/merek ONT — tidak bertahan sebagai kolom hantu.
- Penyempurnaan tampilan daftar (2026-11-28): chart Status hanya dua
  irisan (Online / Offline — kategori "< 24 Jam" dihilangkan), SN ONT
  menjadi tautan `device-link` ke halaman detail (seperti tautan
  Show), dan nilai RX tampil sebagai pill berwarna mengikuti gambar
  referensi: kolom RX dibungkus `span.rx-pill` berisi titik penanda
  chart khusus `rxpower` (di luar grup Overview) yang disembunyikan
  tema; warna pill dari warna irisan dalam tiga kategori (hijau
  "bagus" bila RX > −24 dBm, kuning "waspada" bila −28 s/d −24 dBm,
  merah "buruk" bila di bawah −28 dBm; filter memakai koersi `* 1`
  agar perbandingannya numerik, bukan leksikografis).

## Kenapa beralih

Konfigurasi UI tulisan tangan repo ini sebelumnya hanya mengisi seksi
`ui.index` dan `ui.filters`, sementara seksi `ui.overview` dan `ui.device`
kosong — akibatnya halaman Overview kosong dan komponen titik status di
kolom Inform Terakhir menampilkan "Error!". Mengimpor set UI GACS yang
lengkap menutup kekurangan itu, dan 19 VP mereka (yang men-declare
parameter dasarnya sendiri) jauh lebih lengkap untuk FiberHome/ZTE/Huawei
daripada 3 VP awal repo ini.
