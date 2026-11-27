# Mode Manual — Baca Saja, Perubahan Hanya dari GenieACS

Mode ini untuk operator yang **tidak ingin provisioning otomatis**:
GenieACS hanya membaca/memonitor ONT, dan konfigurasi ONT hanya berubah
bila admin mengubahnya secara manual di GenieACS.
Satu-satunya pengecualian: **kolom TR-069** (`ManagementServer`: URL ACS,
username/password ACS, connection request, periodic inform) tetap diisi
otomatis agar ONT selalu bisa terhubung ke ACS.

## Yang dipasang

| Objek | Nama | Isi | Preset |
|---|---|---|---|
| Provision | `tr069-only` | Men-set HANYA `InternetGatewayDevice.ManagementServer.*` | Event `0 BOOTSTRAP` saja |
| Provision | `readonly-refresh` | Refresh/baca semua parameter penting, tanpa `{value}` = tanpa menulis | Tiap inform (preset tanpa event) |
| Provision lain (`auto-brand`, `universal`, `default-refresh` versi set) | — | **Jangan dipasang / nonaktifkan presetnya** | — |

File: `provisions/tr069-only.js` dan `provisions/readonly-refresh.js`.
Sebelum memakai `tr069-only`, ganti placeholder `ACS_DOMAIN`, `ACS_USER`,
`ACS_PASS`, `CR_USER`, `CR_PASS` dengan nilai ACS Anda.

## Cara kerja perubahan manual

1. GenieACS → **Devices** → pilih ONT → tab **Parameters**.
2. Klik parameter yang mau diubah (mis. `...WLANConfiguration.1.SSID`
   atau `...WANPPPConnection.1.Password`) → edit nilainya → simpan.
3. GenieACS membuat task `SetParameterValues`. Task terkirim:
   - seketika bila ONT bisa dipanggil (connection request / tombol **Summon**), atau
   - pada inform berikutnya (paling lama sesuai `PeriodicInformInterval`, 600 detik).
4. Tidak ada yang menimpa perubahan itu kembali, karena tidak ada provision
   yang men-set parameter tersebut.

## Catatan penting

- **Bedakan dua pasang kredensial TR-069:**
  `ManagementServer.Username/Password` = dipakai ONT untuk login ke ACS.
  `ConnectionRequestUsername/Password` = dipakai ACS untuk memanggil ONT
  (Summon, reboot, refresh instan). Keduanya diisi oleh `tr069-only`.
- Parameter yang oleh firmware ONT ditandai read-only tetap tidak bisa diubah
  manual — itu batas firmware, bukan GenieACS. Tandanya: edit di UI menghasilkan
  fault `Parameter value not writable` / sejenisnya.
- Aksi manual lain tetap tersedia dan memang manual: **Reboot**, **Factory Reset**,
  **Download firmware** — semuanya dari halaman device / task, tidak otomatis.
- Mode ini dan mode otomatis bisa dicampur per kelompok ONT: aktifkan preset
  `auto-brand` hanya untuk tag/kelompok tertentu, sisanya tetap mode manual.
  Jangan aktifkan keduanya untuk ONT yang sama — provision otomatis akan
  menimpa hasil edit manual pada parameter yang sama.
- Virtual Parameters tetap aman dipakai di mode manual: sifatnya hanya
  turunan tampilan (read-only) dari parameter asli.
