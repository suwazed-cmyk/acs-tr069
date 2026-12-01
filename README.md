# acs-tr069 — GenieACS Indonesia: Parameter Lengkap, Provision & Instalasi Satu Perintah

Panduan praktis menjalankan **GenieACS** (ACS / Auto Configuration Server untuk TR-069 / CWMP)
untuk ISP FTTH Indonesia dengan ONT/ONU **campuran merek** (ZTE, Huawei, FiberHome, dll.),
lengkap dengan daftar parameter, provision siap pakai, preset, dan virtual parameter.

> Prinsip repo ini: **tidak ada satu template parameter untuk semua ONT.**
> Parameter mengikuti (1) model data ONT — TR-098 vs TR-181, (2) merek/model ONT,
> dan (3) Serial Number (SN) pemiliknya. Semua pola itu ada di repo ini.

> **GenieACS asli + patch IP virtual.** Repo ini memasang GenieACS resmi dari npm (UI bawaan, tanpa
> tema) plus konfigurasi (provision, preset, virtual parameter). Satu-satunya tambahan pada kode GenieACS
> adalah **patch IP virtual** (opsional, nonaktif bawaan) agar **Summon** tetap jalan untuk ONT di belakang
> MikroTik yang memakai **NETMAP** lewat VPN. Di jaringan lokal tanpa NETMAP patch ini tidak diperlukan.
> Alternatifnya **[ACS-Pro](https://github.com/suwazed-cmyk/acspro)** (patch yang sama + tema & tambahan lain).
> Keduanya **tidak bisa dipasang bersamaan** di VPS yang sama.

## Patch IP virtual (NETMAP)

```
bash tools/virtual-ip.sh status            # lihat status
bash tools/virtual-ip.sh set 10.20.0.0/20  # aktifkan untuk rentang IP virtual
bash tools/virtual-ip.sh off               # nonaktifkan (GenieACS berperilaku asli)
bash tools/virtual-ip.sh rollback          # kembali ke GenieACS tanpa patch
```
Bila dipasang dari panel Gerbangku, rentang IP virtual diatur panel otomatis.

## Sebagai aplikasi panel Gerbangku

Di [Gerbangku](https://github.com/suwazed-cmyk/gerbangku), ACS TR-069 dipasang dari menu **Aplikasi**
(panel menjalankan `install.sh --addon`): UI GenieACS dibuka lewat panel dan cukup login di panel,
ONT menghubungi CWMP lewat VPN panel sehingga port CWMP tidak dibuka ke internet. `install.sh`
mandiri berhenti bila panel Gerbangku terdeteksi, kecuali dijalankan dengan `--paksa-mandiri`.

## Isi repo

| Berkas | Isi |
|---|---|
| [docs/01-instalasi-genieacs.md](docs/01-instalasi-genieacs.md) | Instalasi GenieACS di Ubuntu/Debian VPS (Node.js, MongoDB, systemd, firewall) mengikuti panduan resmi GenieACS |
| [docs/02-parameter-lengkap.md](docs/02-parameter-lengkap.md) | Daftar parameter lengkap TR-098 & TR-181: identitas, TR-069, WAN/PPPoE, WiFi, LAN/DHCP, optik, remote |
| [docs/05-campuran-merek.md](docs/05-campuran-merek.md) | Strategi provision 3 lapis untuk ONT campuran merek + tabel indeks WiFi per merek |
| [docs/06-auto-per-merek-dan-sn.md](docs/06-auto-per-merek-dan-sn.md) | Provision auto-deteksi merek + konfigurasi per SN pelanggan via Tags & NBI API |
| [provisions/](provisions/) | Skrip provision siap tempel ke GenieACS (Admin → Provisions) |
| [virtual-parameters/](virtual-parameters/) | Virtual parameter siap tempel (Admin → Virtual Parameters) |
| [presets/presets.md](presets/presets.md) | Tabel preset yang direkomendasikan |
| [install/](install/) | Skrip installer otomatis + contoh `genieacs.env` + unit systemd |
| [install.sh](install.sh) | **Installer satu perintah** di root repo (lihat Instalasi di bawah) |
| [LICENSE](LICENSE) | Lisensi GPL-3.0 — lihat bagian Lisensi & atribusi di bawah |
| [offline/](offline/) | Pembuat & pemasang paket offline GenieACS v1.2.16 (mirror/source + aplikasi siap jalan) |
| [docs/09-mirror-dan-offline.md](docs/09-mirror-dan-offline.md) | Strategi mirror & cadangan offline GenieACS |
| [docs/10-ui-resmi-kolom-filter.md](docs/10-ui-resmi-kolom-filter.md) | Kustomisasi aman UI resmi: kolom & filter halaman Devices |
| [docs/11-basis-gacs-tanpa-autoconfig.md](docs/11-basis-gacs-tanpa-autoconfig.md) | Basis parameter GACS tanpa autoconfig: yang diambil & yang dibuang |

## Instalasi — cukup SATU perintah, dengan progress bar

Di VPS Ubuntu 22.04/24.04 atau Debian 12 (login sebagai root / pakai sudo).

**Sebelum memulai (disarankan):** segarkan dulu paket sistem — installer
sendiri tetap menjalankan `apt update` pada tahap awalnya, langkah ini
memastikan basis VPS mutakhir sebelum GenieACS dipasang:

```bash
sudo apt update && sudo apt upgrade -y
```

Opsional — bersih-bersih paket yatim yang sudah tidak terpakai setelah
upgrade:

```bash
sudo apt autoremove -y
```

Bila upgrade membawa kernel baru, `sudo reboot` sekali, lalu jalankan
satu baris ini:

```bash
curl -fsSL https://raw.githubusercontent.com/suwazed-cmyk/acs-tr069/main/install.sh | sudo bash
```

Pemasangan berjalan otomatis dengan progress bar 0–100% per tahap, tanpa
pertanyaan apa pun:

1. Repo ter-clone ke `/opt/tr069`; Node.js 20 + MongoDB 7.0 + GenieACS
   terpasang dan berjalan sebagai service systemd.
2. Konfigurasi **mode final** ter-import otomatis: provision `tr069-only`,
   preset bootstrap + readonly, 3 virtual parameter. Kredensial TR-069
   bawaan **admin/admin**, tersimpan di `/opt/genieacs/TR069-CREDENTIALS.txt`
   (hanya root) — **ganti setelah instalasi** (lihat docs/08).
3. UI resmi GenieACS langsung terisi konfigurasi lengkap berbasis paket
   komunitas **GACS** (kolom Devices incl. RX power & suhu, filter, halaman
   device & overview) — **tanpa autoconfig GACS**: provision/preset tetap
   mode final repo ini. Lihat [docs/11](docs/11-basis-gacs-tanpa-autoconfig.md).

Setelah selesai:

| Layanan | Alamat | Kredensial |
|---|---|---|
| UI resmi GenieACS | `http://<IP-SERVER>:3000` | `admin` / `admin` — **ganti setelah login pertama** |
| CWMP (untuk ONT) | `http://<IP-SERVER>:7547` | lihat `TR069-CREDENTIALS.txt` |

**Panel tidak termasuk repo ini.** Panel ACS dikembangkan sebagai proyek
terpisah yang berkomunikasi dengan GenieACS lewat antarmuka standarnya
(NBI API) — repo ini berhenti di GenieACS stock + konfigurasi mode final.

**Cadangan mirror & offline:** GenieACS itu self-hosted dan open source
(AGPL-3.0) — server yang sudah terpasang tidak bergantung ke proyek
aslinya. Untuk memasang di VPS baru walau upstream hilang, buat paket
offline dengan `offline/make-offline-bundle.sh` — lihat
[docs/09](docs/09-mirror-dan-offline.md).

Alternatif: clone manual lalu `sudo bash install/install.sh` memberi hasil
yang sama (lewati import konfigurasi dengan `GENIEACS_SKIP_IMPORT=1`).
Panduan langkah demi langkah ada di
[docs/01-instalasi-genieacs.md](docs/01-instalasi-genieacs.md).

Setelah selesai, GenieACS UI dapat dibuka di `http://<IP-SERVER>:3000`
(login awal `admin` / `admin` — **wajib ganti password setelah login pertama**).

Port yang dipakai:

| Port | Layanan | Akses |
|---|---|---|
| 7547 | CWMP (ONT ↔ ACS) | Publik (dari jaringan ONT) |
| 7557 | NBI API | Hanya localhost / panel tepercaya |
| 7567 | File Server (firmware) | Terbatas |
| 3000 | Web UI | Hanya admin (VPN/IP whitelist) |

## Mode yang dipakai repo ini (default)

**Mode manual dengan pengecualian TR-069** — lihat SOP lengkapnya di
[docs/08-sop-mode-final.md](docs/08-sop-mode-final.md):

- Teknisi di ONT hanya mengisi **URL TR-069** (+ Enable TR069 & Inform).
- Setelah inform pertama, provision `tr069-only` mengisi sisa kolom TR-069 saja:
  username/password ACS, connection request username/password, inform interval.
- Setting lain (PPPoE, WiFi, LAN) **tidak otomatis** — hanya berubah bila admin
  mengeditnya manual di GenieACS. Provision `readonly-refresh` hanya membaca.
- File provision mode otomatis (`universal.js`, `auto-brand.js`) disimpan sebagai
  referensi/opsional dan **tidak dipasang** pada mode default ini.

## Urutan pakai setelah instalasi

1. Colok 1 ONT uji per model → pastikan inform masuk dan Device ID (berisi SN) muncul.
2. Buka tab Parameters ONT itu → verifikasi akar (`InternetGatewayDevice`/`Device`) dan indeks WAN/WLAN.
3. Tambahkan Virtual Parameters dari folder `virtual-parameters/`.
4. Tambahkan Provisions dari folder `provisions/` — mulai dari `universal`, lalu `auto-brand`.
5. Tambahkan Presets sesuai `presets/presets.md`.
6. Catat pemetaan SN → PPPoE/SSID pelanggan, pasang via Tags (lihat docs/06).
7. Rollout per batch ±20 ONT per model, pantau Admin → Faults.

## Lisensi & atribusi

Repo ini dilisensikan di bawah **GNU General Public License v3.0** — teks
lengkapnya di berkas [LICENSE](LICENSE). Alasannya: konfigurasi UI resmi
dan sebagian besar virtual parameter di repo ini diturunkan dari paket
komunitas **GACS** ([safrinnetwork/GACS-Ubuntu-22.04](https://github.com/safrinnetwork/GACS-Ubuntu-22.04),
GPL-3.0) — rincian apa yang diambil dan apa yang dibuang ada di
[docs/11](docs/11-basis-gacs-tanpa-autoconfig.md). Virtual parameter karya
repo ini sendiri (antara lain `TXPower`, `RXCategory`, `pppoeUsername2`)
didistribusikan di bawah lisensi yang sama sebagai bagian dari paket ini.

GenieACS sendiri (AGPL-3.0, [genieacs/genieacs](https://github.com/genieacs/genieacs))
**tidak termasuk** repo ini: ia dipasang utuh tanpa modifikasi dari npm
oleh installer dan tetap berlisensi menurut ketentuan proyek aslinya.

## Catatan

- Dokumentasi parameter di repo ini adalah rangkuman standar TR-098/TR-181 dan pola
  lapangan ONT yang umum di Indonesia; indeks per merek tetap wajib diverifikasi
  pada firmware ONT yang Anda pakai.
- GenieACS adalah perangkat lunak open source (AGPL-3.0) dari proyek
  [GenieACS](https://github.com/genieacs/genieacs) — repo ini hanya berisi panduan,
  parameter, dan skrip provision, bukan GenieACS itu sendiri.
- Referensi resmi: https://docs.genieacs.com/en/latest/installation-guide.html
