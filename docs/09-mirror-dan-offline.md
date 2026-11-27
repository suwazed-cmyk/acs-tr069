# Mirror & Paket Offline GenieACS

GenieACS bersifat **self-hosted**: server yang sudah terpasang TIDAK bergantung
ke server/proyek GenieACS mana pun (tidak ada aktivasi atau lisensi online),
jadi VPS yang sudah jalan tetap berfungsi walau proyek aslinya berhenti.
Yang perlu diamankan adalah kemampuan **memasang di VPS baru**.

## Yang sudah disiapkan

| Cadangan | Isi |
|---|---|
| Clone mirror lokal | `git clone --mirror https://github.com/genieacs/genieacs.git` — seluruh riwayat + semua tag (dibuat 2026-11-27, 5,5 MB) |
| Source rilis tetap | `genieacs-v1.2.16.tar.gz`, SHA-256: `4eff8f71481f3fc05da893a9754e08e56dcd7f04349c87525ec4ea530b95f76b` |
| Paket npm tetap | `genieacs@1.2.16` di registry npm (`registry.npmjs.org/genieacs/-/genieacs-1.2.16.tgz`) |
| Fork di GitHub user | Fork repo `genieacs/genieacs` dari halaman GitHub-nya (satu klik tombol **Fork**) agar mirror ikut tersimpan di akun sendiri |

## Membuat paket offline (di mesin berinternet)

```bash
bash offline/make-offline-bundle.sh
```

Menghasilkan folder `genieacs-offline/` berisi:

- `genieacs-prefix.tar.gz` — GenieACS 1.2.16 terpasang lengkap dengan seluruh
  dependensi npm-nya (yang menjalankan server, bukan sekadar source).
- `genieacs-v1.2.16.tar.gz` — source code resmi untuk dibaca/dibangun ulang.
- `SHA256SUMS` — checksum keduanya.

Simpan folder ini di minimal dua tempat (VPS lain + media lokal).

## Memasang dari paket offline (di VPS tujuan)

Syarat: Node.js 20 dan MongoDB sudah terpasang (keduanya proyek terpisah
yang jauh lebih besar; paket apt-nya bisa diamankan terpisah dengan
`apt-get install --download-only`), user `genieacs`, `/opt/genieacs`, dan
unit systemd sudah dibuat installer utama repo ini. Lalu:

```bash
sudo bash offline/install-offline.sh /path/ke/genieacs-offline
bash install/import-config.sh
```

## Yang tetap harus dibackup terpisah

Source code dan paket offline **tidak berisi data kamu**. Backup berkala
tetap wajib untuk:

- Dump MongoDB database `genieacs` (devices, provisions, presets, config).
- `/opt/genieacs/genieacs.env`, `/opt/genieacs/TR069-CREDENTIALS.txt`,
  dan `/opt/genieacs/panel.env` (bila panel terpasang).
