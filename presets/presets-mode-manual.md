# Preset untuk Mode Manual (baca saja + TR-069 saja)

| Preset | Weight | Events | Provision | Fungsi |
|---|---|---|---|---|
| `tr069-bootstrap` | 0 | `0 BOOTSTRAP` | `tr069-only` | Isi kolom TR-069 saja saat ONT pertama kali kenal ACS |
| `readonly` | 10 | (kosong = tiap inform) | `readonly-refresh` | Baca/refresh parameter, tidak mengubah apa pun |

Untuk ONT TR-181, tambahkan preset yang sama dengan provision `tr069-only-tr181`.
Jangan pasang preset `bootstrap`/`universal` dari `presets.md` (mode otomatis)
bersamaan dengan tabel ini untuk ONT yang sama.
Detail: lihat `docs/07-mode-manual.md`.
