# UI Modern — panel.js (Node.js)

Satu file Node.js **tanpa dependensi npm** (`panel.js`) berisi panel GenieACS
modern: daftar ONT dengan status online, merek/model, IP WAN, SSID, user PPPoE
(dari Virtual Parameter), pencarian & filter, drawer detail, edit manual
WiFi/PPPoE, refresh & reboot — sesuai mode manual repo ini (perubahan hanya
atas perintah admin di panel). Berjalan memakai Node yang sama dengan
GenieACS; **tidak perlu PHP/Apache**.

## Cara pasang

Panel dipasang **terpisah** dari installer utama GenieACS, satu perintah:

```bash
curl -fsSL https://raw.githubusercontent.com/suwazed-cmyk/acs-tr069/main/install-panel.sh | sudo bash
```

Hasilnya: service `genieacs-panel` (port 3001, password acak di
`/opt/genieacs/panel.env`). Pasang manual bila perlu:

1. Pastikan GenieACS jalan dan NBI menjawab di server yang sama:
   `curl http://127.0.0.1:7557/devices/?projection=_id`
2. Salin `panel.js` ke `/opt/genieacs/panel.js` dan unit
   `systemd/genieacs-panel.service` ke `/etc/systemd/system/`.
3. Buat `/opt/genieacs/panel.env`:

   ```
   PORT=3001
   NBI_URL=http://127.0.0.1:7557
   PANEL_PASSWORD=isi-password-panel
   ONLINE_LIMIT=900
   ```

4. `systemctl daemon-reload && systemctl enable --now genieacs-panel`
5. Buka `http://<IP-SERVER>:3001`.

Konfigurasi juga bisa lewat environment langsung saat menjalankan
`node panel.js` (PORT, NBI_URL, PANEL_PASSWORD, ONLINE_LIMIT).

## Keamanan

- Panel meneruskan ke NBI dari sisi server; **port 7557 jangan dibuka publik**.
- Isi `PANEL_PASSWORD` sebelum panel dibuka ke jaringan; lebih aman lagi
  batasi port 3001 hanya dari IP manajemen/VPN.
- Task yang diizinkan panel hanya: setParameterValues, getParameterValues,
  reboot, factoryReset. Factory reset **tidak punya tombol** di UI
  (disengaja) — lakukan dari UI resmi GenieACS bila benar-benar perlu.

## Catatan

- Status Online = inform terakhir < `ONLINE_LIMIT` detik (default 900).
- Kolom IP WAN/SSID/PPPoE membaca Virtual Parameter `WANIPAddress`, `SSID`,
  `PPPoEUsername` yang dibuat importer mode final.
