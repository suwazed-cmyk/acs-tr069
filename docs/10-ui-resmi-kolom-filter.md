# Kustomisasi UI Resmi — Kolom & Filter (Cara Aman)

> **Pembaruan:** konfigurasi UI tulisan tangan di dokumen ini sudah
> digantikan set UI lengkap berbasis GACS (termasuk seksi `ui.device` &
> `ui.overview`) — lihat [docs/11](11-basis-gacs-tanpa-autoconfig.md).
> Prinsip amannya tetap sama: hanya konfigurasi `ui.*`, tanpa mengubah
> file GenieACS.

UI resmi GenieACS (port 3000) dikustomisasi **hanya** lewat konfigurasi
`ui.*` di database — mekanisme resmi yang memang disediakan GenieACS
(skema mengikuti bawaan v1.2 di `lib/init.ts`). Tidak ada file GenieACS
yang diubah, jadi update GenieACS tidak merusak kustomisasi ini.

Importer repo ini (`install/import-config.js`) memasangnya otomatis.

## Kolom halaman Devices (ui.index)

| # | Kolom | Parameter |
|---|---|---|
| 0 | Serial Number (tautan ke detail) | `DeviceID.SerialNumber` |
| 1 | Merek | `DeviceID.Manufacturer` |
| 2 | Product Class | `DeviceID.ProductClass` |
| 3 | IP WAN | `VirtualParameters.WANIPAddress` |
| 4 | SSID | `VirtualParameters.SSID` |
| 5 | User PPPoE | `VirtualParameters.PPPoEUsername` |
| 6 | Firmware | `InternetGatewayDevice.DeviceInfo.SoftwareVersion` |
| 7 | Inform Terakhir (+ titik status online) | `DATE_STRING(Events.Inform)` |
| 8 | Tags | `Tags` |

Kolom 3–5 membaca Virtual Parameter repo ini, jadi nilainya konsisten
lintas merek (tidak terikat indeks WAN/WLAN per merek).

## Filter pencarian (ui.filters)

Serial number, Product class, Merek, Tag, IP WAN, SSID, dan User PPPoE —
semuanya tipe `string` kecuali Tag yang tipe `tag`.

## Mengembalikan ke bawaan

Hapus kunci `ui.index.*` dan `ui.filters.*` dari Admin → Config di UI
resmi (atau koleksi `config` di MongoDB), lalu restart `genieacs-ui`;
GenieACS akan menawarkan penyemaian ulang konfigurasi bawaan.
