#!/usr/bin/env python3
# Audit kelengkapan data GenieACS (baca-saja, lewat NBI lokal).
# Menilai per perangkat: layanan WAN, SSID + AssociatedDevice, Hosts,
# MAC perangkat, dan nilai virtual parameter penting — lalu hanya
# melaporkan ringkasan + anomali, supaya mudah dibaca/dikirim.
# Pakai: python3 audit.py [file.json]  (default: ambil dari NBI 7557)
import json
import subprocess
import sys
import time

if len(sys.argv) > 1:
    devices = json.load(open(sys.argv[1]))
else:
    out = subprocess.run(
        ["curl", "-s", "http://127.0.0.1:7557/devices/"],
        capture_output=True, text=True, timeout=120)
    devices = json.loads(out.stdout)


def val(node):
    if isinstance(node, dict):
        return node.get("_value")
    return None


def sub(node, *keys):
    for k in keys:
        if not isinstance(node, dict):
            return None
        node = node.get(k)
    return node


def instances(node):
    if not isinstance(node, dict):
        return {}
    return {k: v for k, v in node.items() if not k.startswith("_")}


print(f"Total perangkat: {len(devices)}")
print("=" * 78)
for dev in devices:
    did = dev.get("_id", "?")
    parts = did.split("-")
    model = parts[1] if len(parts) > 1 else "?"
    sn = parts[-1] if parts else "?"
    igd = dev.get("InternetGatewayDevice")
    flags = []
    if igd is None:
        print(f"{model} {sn} | BUKAN TR-098 (akar InternetGatewayDevice tidak ada)")
        continue

    # --- WAN ---
    wan = []
    cds = instances(sub(igd, "WANDevice", "1", "WANConnectionDevice"))
    for cd_idx in sorted(cds, key=lambda x: int(x) if x.isdigit() else 0):
        cd = cds[cd_idx]
        for kind in ("WANPPPConnection", "WANIPConnection"):
            for inst in instances(cd.get(kind)):
                c = cd[kind][inst]
                wan.append((cd_idx, "PPP" if kind.startswith("WANPPP") else "IP",
                            val(c.get("Name")) or "?",
                            val(c.get("ExternalIPAddress")) or "-"))
    if not any(w[1] == "PPP" for w in wan):
        flags.append("TIDAK ADA PPP")

    # --- WLAN ---
    ssids, assoc_total, assoc_entries = [], 0, 0
    wlans = instances(sub(igd, "LANDevice", "1", "WLANConfiguration"))
    for idx in sorted(wlans, key=lambda x: int(x) if x.isdigit() else 0):
        w = wlans[idx]
        s = val(w.get("SSID"))
        if s:
            ssids.append(s)
        n = val(w.get("WLAN_AssociatedDeviceNumberOfEntries"))
        if isinstance(n, int):
            assoc_entries += n
        assoc_total += len(instances(w.get("AssociatedDevice")))
    if not ssids:
        flags.append("SSID KOSONG")
    if assoc_entries > 0 and assoc_total == 0:
        flags.append(f"ASSOCDEV KOSONG (klaim {assoc_entries} perangkat)")

    # --- Hosts ---
    hosts = instances(sub(igd, "LANDevice", "1", "Hosts", "Host"))
    hosts_isi = sum(
        1 for h in hosts.values()
        if val(h.get("MACAddress")) and val(h.get("IPAddress")))
    if hosts and hosts_isi == 0:
        flags.append(f"HOSTS {len(hosts)} SEMUA KOSONG")
    elif hosts and hosts_isi < len(hosts):
        flags.append(f"HOSTS {hosts_isi}/{len(hosts)} terisi")

    # --- MAC + VP ---
    devmac = val(sub(igd, "DeviceInfo", "MACAddress"))
    if not devmac:
        flags.append("DeviceInfo.MAC -")
    vp = dev.get("VirtualParameters") or {}
    vpval = {k: val(vp.get(k)) for k in
             ("PonMac", "pppoeIP", "IPTR069", "RXPower", "getponmode",
              "pppoeUsername2")}
    if not vpval.get("PonMac"):
        flags.append("PonMac KOSONG")
    if vpval.get("RXPower") in (None, "", "N/A"):
        flags.append("RX -")
    if not vpval.get("pppoeUsername2"):
        flags.append("ID PPPoE KOSONG")

    last = dev.get("_lastInform")
    umur = ""
    if last:
        try:
            t = time.mktime(time.strptime(last[:19], "%Y-%m-%dT%H:%M:%S"))
            umur = f" | inform {int((time.time()-t)//60)} mnt lalu"
        except Exception:
            pass
    wan_s = "; ".join(f"CD{i} {k} {n} {ip}" for i, k, n, ip in wan) or "-"
    print(f"{model} {sn}{umur}")
    print(f"  WAN: {wan_s}")
    print(f"  SSID: {len(ssids)} ({', '.join(ssids[:3])}) | AssocDev: "
          f"{assoc_total} | Hosts: {hosts_isi}/{len(hosts)} | "
          f"PonMac: {vpval.get('PonMac') or '-'} | RX: "
          f"{vpval.get('RXPower')} | PON: {vpval.get('getponmode')}")
    if flags:
        print(f"  ** ANOMALI: {', '.join(flags)}")
print("=" * 78)
print("Selesai.")
