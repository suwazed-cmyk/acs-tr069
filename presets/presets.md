# Preset yang Direkomendasikan

Pasang di GenieACS → Admin → Presets, setelah Provisions & Virtual Parameters dibuat.

| Preset | Weight | Events | Provision | Fungsi |
|---|---|---|---|---|
| `bootstrap` | 0 | `0 BOOTSTRAP` | `auto-brand` | Konfigurasi awal (PPPoE + WiFi per merek & per SN) saat ONT pertama kali kenal ACS |
| `universal` | 5 | (kosong = tiap inform) | `universal` | Set ManagementServer (URL, PeriodicInform 600) + refresh monitoring, semua merek |
| `default` | 10 | (kosong = tiap inform) | `default-refresh` | Refresh ringan parameter monitoring |
| `periodic-check` | 20 | `2 PERIODIC` | `default-refresh` | Cadangan refresh saat event PERIODIC |

Catatan:
- Provision TR-181 (`Device.*`) dibuat sebagai preset terpisah — jangan campur path
  TR-098 dan TR-181 dalam satu provision, karena path yang tidak ada menimbulkan fault.
- Untuk ONT bermerek yang indeks 5 GHz-nya belum terverifikasi, nonaktifkan dulu
  cabang merek itu di `auto-brand` (atau jangan aktifkan preset bootstrap untuk
  batch merek tersebut) sampai 1 unit ujinya lolos.
