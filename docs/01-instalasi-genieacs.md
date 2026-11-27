# Instalasi GenieACS di VPS (Ubuntu / Debian)

Mengikuti [panduan instalasi resmi GenieACS](https://docs.genieacs.com/en/latest/installation-guide.html):
GenieACS membutuhkan **Node.js ≥ 12.13** (repo ini memakai Node.js 20 LTS) dan
**MongoDB ≥ 3.6** (repo ini memakai MongoDB 7.0), diinstal dari NPM, dan dijalankan
sebagai 4 service systemd: `genieacs-cwmp`, `genieacs-nbi`, `genieacs-fs`, `genieacs-ui`.

Sistem yang dipakai panduan ini: **Ubuntu 22.04 / 24.04** atau **Debian 12**, akses root/sudo.
Spesifikasi minimal yang nyaman: 2 vCPU, 2 GB RAM (untuk < 1.000 ONT), disk 20 GB.

---

## 1. Update sistem & alat dasar

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install curl gnupg git ufw
```

## 2. Install Node.js 20 LTS (NodeSource)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt -y install nodejs
node -v   # v20.x
npm -v
```

## 3. Install MongoDB 7.0

```bash
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
  sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor

# Ubuntu 22.04 (jammy) — sesuaikan codename: jammy (22.04), noble (24.04), bookworm (Debian 12)
echo "deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | \
  sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
# Debian 12: ganti baris di atas menjadi:
# echo "deb [ signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/7.0 main" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

sudo apt update
sudo apt -y install mongodb-org
sudo systemctl enable --now mongod
mongosh --eval 'db.runCommand({ping:1})'   # { ok: 1 }
```

## 4. Install GenieACS dari NPM

Selalu gunakan rilis 1.2.x **terbaru** (jangan pin versi lama — ada perbaikan keamanan penting di rilis-rilis 1.2.x terakhir):

```bash
sudo npm install -g genieacs@1.2
which genieacs-cwmp genieacs-nbi genieacs-fs genieacs-ui
```

## 5. User, folder & file environment

```bash
sudo useradd --system --no-create-home --user-group genieacs
sudo mkdir -p /opt/genieacs/ext /var/log/genieacs
sudo chown genieacs:genieacs /opt/genieacs/ext /var/log/genieacs
sudo nano /opt/genieacs/genieacs.env
```

Isi `genieacs.env` (contoh juga ada di `install/genieacs.env.example`):

```ini
GENIEACS_CWMP_ACCESS_LOG_FILE=/var/log/genieacs/genieacs-cwmp-access.log
GENIEACS_NBI_ACCESS_LOG_FILE=/var/log/genieacs/genieacs-nbi-access.log
GENIEACS_FS_ACCESS_LOG_FILE=/var/log/genieacs/genieacs-fs-access.log
GENIEACS_UI_ACCESS_LOG_FILE=/var/log/genieacs/genieacs-ui-access.log
GENIEACS_DEBUG_FILE=/var/log/genieacs/genieacs-debug.yaml
NODE_OPTIONS=--enable-source-maps
GENIEACS_EXT_DIR=/opt/genieacs/ext
# WAJIB untuk login UI di v1.2.16 — tanpa ini muncul banner "UI_JWT_SECRET is not set"
# dan login gagal. install.sh repo ini mengisinya otomatis dengan nilai acak.
GENIEACS_UI_JWT_SECRET=isi-string-acak-panjang-di-sini
```

## 6. Unit systemd (4 service)

Buat 4 berkas di `/etc/systemd/system/` — isinya sama persis dengan contoh di
folder `install/systemd/` repo ini. Polanya (untuk `genieacs-cwmp`):

```ini
[Unit]
Description=GenieACS CWMP
After=network.target

[Service]
User=genieacs
EnvironmentFile=/opt/genieacs/genieacs.env
ExecStart=/usr/bin/genieacs-cwmp

[Install]
WantedBy=default.target
```

Ulangi untuk `genieacs-nbi`, `genieacs-fs`, `genieacs-ui` (sesuaikan `Description` dan `ExecStart`).
Perintah resmi alternatifnya: `sudo systemctl edit --force --full genieacs-cwmp`, dst.

Lalu aktifkan semuanya:

```bash
sudo systemctl daemon-reload
for s in cwmp nbi fs ui; do
  sudo systemctl enable --now genieacs-$s
  sudo systemctl status genieacs-$s --no-pager
done
```

## 7. Firewall

```bash
sudo ufw allow 7547/tcp comment 'GenieACS CWMP dari ONT'
sudo ufw allow from <IP-ADMIN-ANDA> to any port 3000 proto tcp comment 'GenieACS UI admin saja'
# 7557 (NBI) dan 7567 (FS) JANGAN dibuka ke publik — cukup localhost/panel satu server.
sudo ufw enable
```

Catatan produksi: bila panel (ACS Panel / Customer Portal) berjalan di server yang sama,
biarkan NBI hanya mendengarkan lokal/panel. Bila panel di server lain, izinkan 7557
**hanya** dari IP server panel itu.

## 8. Login pertama & pengamanan

1. Buka `http://<IP-SERVER>:3000` → login `admin` / `admin`.
2. **Segera ganti password admin** (Admin → Users).
3. Di Admin → Config, atur kredensial CWMP (`cwmp.auth` / connection request) sesuai
   kebijakan Anda, dan samakan dengan yang di-set ke ONT (lihat docs/02 bagian ManagementServer).
4. Uji dengan 1 ONT: arahkan URL ACS ONT ke `http://<IP-atau-DOMAIN>:7547/`,
   `PeriodicInformEnable=true`, interval 600. Device harus muncul di menu Devices
   dengan Device ID berisi Serial Number ONT.

## 9. (Opsional) Reverse proxy + HTTPS untuk UI

Untuk UI di balik domain (mis. `acs.contoh.net`) gunakan Nginx sebagai reverse proxy ke
`127.0.0.1:3000` dan sertifikat Let's Encrypt. **CWMP (7547) biarkan HTTP langsung**
— mayoritas ONT tidak mendukung ACS URL HTTPS dengan sertifikat publik dengan benar,
dan jalur ONT biasanya lewat jaringan manajemen/VPN tersendiri.

## 10. Verifikasi & troubleshooting instalasi

```bash
sudo systemctl status genieacs-cwmp genieacs-nbi genieacs-fs genieacs-ui mongod
ss -tlnp | grep -E '3000|7547|7557|7567|27017'
curl -s http://127.0.0.1:7557/devices/?projection=_id | head -c 300   # NBI merespons
tail -f /var/log/genieacs/genieacs-cwmp-access.log                     # log inform ONT
```

| Gejala | Cek |
|---|---|
| UI tidak bisa dibuka | Service `genieacs-ui` jalan? Port 3000 di firewall? `journalctl -u genieacs-ui` |
| ONT tidak muncul | ONT bisa mencapai IP:7547? URL ACS & interval di ONT benar? Log CWMP di atas |
| Service gagal start setelah upgrade Node | Install ulang: `sudo npm install -g genieacs@1.2` lalu restart keempat service |
| Disk penuh oleh log/debug | Batasi `GENIEACS_DEBUG_FILE` hanya saat debugging; rotasi log di `/var/log/genieacs` |

## Cara otomatis

Seluruh langkah 1–7 di atas sudah dirangkum dalam `install/install.sh` repo ini:

```bash
sudo bash install/install.sh
```

Skrip itu **tidak** mengganti password admin dan **tidak** membuka port 7557/7567 ke publik —
dua hal itu disengaja agar Anda melakukannya secara sadar.
