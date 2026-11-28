// RXCategory — kategori kualitas RX (Bagus / Waspada / Buruk) dari RXPower.
//
// VP ini ada karena chart Overview "Optical RX" dihitung GenieACS di sisi
// server sebagai query MongoDB: filter rentang numerik di atas RXPower
// (yang tersimpan sebagai xsd:string) tidak bisa dikonversi dengan benar
// oleh GenieACS — perbandingan numerik ">" / ">=" terhadap parameter
// string menghasilkan klausa yang cocok untuk SEMUA perangkat, sedangkan
// "<" / "<=" tidak cocok untuk satu pun (lib/db/synth.ts v1.2.16).
// Akibatnya chart selalu membaca Bagus = semua perangkat. Kategori yang
// dimaterialkan sebagai string ini memungkinkan irisan chart memakai
// filter kesetaraan string, yang konversinya benar.
//
// Ambang sama persis dengan titik warna kolom RX di daftar perangkat
// (chart rxpower): Bagus bila RX > -24 dBm, Waspada bila -28..-24 dBm,
// Buruk bila RX < -28 dBm. Tanpa nilai RX yang valid hasilnya string
// kosong — perangkat tidak masuk irisan mana pun.
let m = "";

const found = declare("VirtualParameters.RXPower", {value: Date.now()});
for (const p of found) {
  const raw = p.value && p.value[0];
  if (raw === undefined || raw === null || raw === "") continue;
  const num = typeof raw === "number" ? raw : parseFloat(String(raw));
  if (isNaN(num)) continue;
  if (num > -24) m = "Bagus";
  else if (num >= -28) m = "Waspada";
  else m = "Buruk";
  break;
}

return {writable: false, value: [m, "xsd:string"]};
