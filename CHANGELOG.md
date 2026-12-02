# Catatan perubahan ACS TR-069

## 1.2.1
- Perbaikan: layanan GenieACS tidak lagi diarahkan ke /usr/bin/genieacs-* yang tidak ada. Saat pasang/perbarui, ExecStart mengikuti biner yang sebenarnya (build patch IP virtual bila terpasang, selain itu lokasi npm global)
- `tools/virtual-ip.sh rollback` menolak bila biner GenieACS npm tidak ditemukan, alih-alih menulis path yang salah

## 1.2.0
- Patch IP virtual (NETMAP) ikut dipasang (nonaktif bawaan): Summon tetap jalan untuk ONT di belakang NETMAP lewat VPN
- Rentang IP virtual diatur otomatis bila dipasang dari panel Gerbangku; `tools/virtual-ip.sh` untuk pemakaian mandiri

## 1.1.0
- Installer baru: port bawaan GenieACS dicek dulu dan digeser otomatis bila terpakai, Node.js 20+ yang sudah ada dipakai ulang
- Mode add-on untuk panel Gerbangku (`install.sh --addon`): UI hanya lewat panel, port CWMP tidak dibuka ke internet
- Tidak bisa dipasang bersamaan dengan ACS-Pro (GenieACS modifikasi) di VPS yang sama
