# SOP Mode Final — Teknisi Isi URL Saja, Sisanya Manual dari GenieACS

Mode inilah yang dipakai repo ini secara default:

- **Di ONT:** teknisi hanya mengisi URL TR-069 (+ menyalakan TR069 & Inform).
- **Di GenieACS:** sisa kolom TR-069 (username, password, connection request,
  inform interval) terisi otomatis setelah inform pertama.
- **Semua setting lain** (PPPoE, WiFi, LAN, dll.) **tidak otomatis** —
  hanya berubah bila admin mengeditnya manual di GenieACS.

---

## A. Persiapan di GenieACS (sekali saja, oleh admin)

1. Install GenieACS — lihat `docs/01-instalasi-genieacs.md`.
2. **Autentikasi CWMP di server biarkan longgar dulu** (default GenieACS).
   Jangan aktifkan penolakan kredensial sebelum langkah D selesai untuk
   batch pertama — ONT datang dengan kredensial bawaan pabrik yang
   berbeda-beda, dan harus diterima dulu agar bisa dirapikan.
3. Admin → **Provisions**, buat 2 provision saja:
   - `tr069-only` — dari `provisions/tr069-only.js`
     (ganti dulu `ACS_USER`, `ACS_PASS`, `CR_USER`, `CR_PASS` di dalamnya;
     untuk ONT TR-181 tambahkan juga `tr069-only-tr181` dari file kembarannya)
   - `readonly-refresh` — dari `provisions/readonly-refresh.js`
4. Admin → **Presets**, buat 2 preset saja (lihat `presets/presets-mode-manual.md`):
   - `tr069-bootstrap` → event `0 BOOTSTRAP` → provision `tr069-only`
   - `readonly` → tanpa event (tiap inform) → provision `readonly-refresh`
5. **Pastikan TIDAK ada provision/preset lain yang aktif** (auto-brand,
   universal, atau bawaan paket parameter lain seperti provision `default`
   & `inform` dari repo GACS) — satu saja yang aktif akan mengembalikan
   perilaku otomatis penuh.
6. Virtual Parameters boleh dipasang (sifatnya hanya tampilan/read-only).

## B. Di ONT (oleh teknisi, per pemasangan)

Contoh halaman: Network → Remote Management → ACS Server (FiberHome dsb.)

1. `TR069 Enable` → **Enable**
2. `URL` → `http://<ALAMAT-ACS>:7547`  ← satu-satunya isian yang diketik
3. `Inform Enable` → **Enable**
4. Kolom lain (Username, Password, Connection Request Path/Port/Username/
   Password, Inform Interval) **biarkan bawaan pabrik, jangan diubah**
5. **Apply** — selesai. Reboot ONT bila ingin inform pertama langsung
   terkirim (kalau tidak, tunggu maksimal 1x Inform Interval bawaan).

## C. Verifikasi (admin, di GenieACS)

1. Menu **Devices**: ONT muncul dengan Device ID berisi Serial Number-nya.
2. Buka device → tab Parameters → cari `ManagementServer`:
   Username/Password & ConnectionRequestUsername/Password harus sudah
   berubah menjadi nilai standar dari provision (bukan lagi bawaan pabrik),
   dan `PeriodicInformInterval` sesuai yang diatur (300).
3. Klik **Summon** di halaman device: ONT harus merespons — tanda
   kredensial Connection Request yang baru sudah bekerja dua arah.

## D. Setting manual setelahnya (cara kerja sehari-hari)

- Ubah SSID, password WiFi, PPPoE, reboot, dll.: **Devices → pilih ONT →
  tab Parameters → klik parameter → edit → simpan**, atau tombol aksi
  (Reboot) di halaman device.
- Perubahan terkirim seketika saat Summon/connection request berhasil,
  atau paling lama pada inform berikutnya (sesuai Inform Interval).
- Tidak ada provision yang akan menimpa hasil edit manual itu.

## E. Setelah semua ONT rapi (opsional, pengamanan)

Bila seluruh ONT sudah memakai kredensial standar dari provision,
autentikasi CWMP di server GenieACS boleh dikunci agar hanya menerima
`ACS_USER`/`ACS_PASS` tersebut. ONT baru tetap bisa masuk selama
provision `tr069-only` berjalan pada bootstrap dalam mode yang Anda
tetapkan — uji 1 ONT baru dulu sebelum mengunci untuk semua.

## Troubleshooting

| Gejala | Penyebab & obat |
|---|---|
| ONT tidak muncul di Devices | TR069/Inform Enable belum ON, URL salah/port 7547 tertutup, atau VLAN manajemen tidak sampai ke ACS. Cek dari halaman ACS Server ONT & log CWMP |
| ONT muncul tapi kolom TR-069 tidak berubah | Preset `tr069-bootstrap` belum aktif / event bukan `0 BOOTSTRAP` / ada fault di Admin → Faults. Hapus device dari GenieACS lalu biarkan inform ulang untuk memicu bootstrap lagi |
| Setelah ganti kredensial, ONT berhenti lapor | Nilai di provision tidak sama dengan yang diharapkan server (autentikasi server sudah dikunci dgn nilai lain). Samakan, atau longgarkan autentikasi server |
| Summon gagal tapi inform berkala jalan | Alamat Connection Request ONT tidak terjangkau dari server (NAT/VLAN) atau CR password belum sinkron. Cek `ManagementServer.ConnectionRequestURL` di tab Parameters |
| Setting PPPoE/WiFi berubah sendiri | Ada provision otomatis lain yang masih aktif — lihat langkah A.5 |

## Penegakan interval inform (enforce-inform)

Update perilaku: selain pengisian sekali saat bootstrap oleh
`tr069-only`, dua kolom `PeriodicInformEnable` dan
`PeriodicInformInterval` kini **ditegakkan di setiap session** oleh
provision `enforce-inform` (terpasang di preset `readonly`). Bila
interval sebuah ONT diubah manual atau warisan ACS lama (mis. 1200),
ACS mengembalikannya ke interval standar (bawaan 300, env
`GENIEACS_IMPORT_INTERVAL`) pada inform berikutnya — tanpa menyentuh
setting lain apa pun. Ini pengecualian yang sama dengan kolom TR-069
lainnya: hanya keluarga ManagementServer yang boleh diisi/dijaga ACS.
Jendela status Online di UI dihitung importer dari interval yang sama
(2x interval + 60), jadi koreksi interval dan penilaian status tidak
pernah selisih. ONT yang informnya mati total tetap perlu disentuh
sekali (Summon/reboot) sebelum bisa ditegakkan, karena ACS hanya bisa
mengoreksi saat ada session.

## Kredensial bawaan admin/admin

Mulai paket ini, kredensial TR-069 bawaan adalah **admin/admin**
(ACS_USER/ACS_PASS dan CR_USER/CR_PASS) agar pemasangan pertama
semudah mungkin. Perlakukan sebagai kata sandi sementara:

- Ganti setelah instalasi berjalan: edit `/opt/genieacs/TR069-CREDENTIALS.txt`
  lalu jalankan ulang `sudo bash install/import-config.sh`, ATAU edit
  provision `tr069-only` langsung di dashboard GenieACS (Admin →
  Provisions). File kredensial yang sudah ada tidak pernah ditimpa
  importer, jadi perubahan selalu disengaja.
- Samakan nilai yang sama di profile TR-069 OLT (username/password)
  agar kedua penulis menulis nilai identik.
- ONT yang sudah terlanjur bootstrap memakai kredensial lama di
  kolomnya; nilai baru berlaku untuk bootstrap berikutnya atau edit
  manual per perangkat di tab Parameters. Selama autentikasi CWMP di
  server belum dikunci, perbedaan ini tidak memutus inform.
