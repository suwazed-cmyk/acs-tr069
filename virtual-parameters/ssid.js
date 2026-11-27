// Virtual Parameter: SSID (WiFi 2.4 GHz, indeks 1)
let m = declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID", {value: 1});
if (m.size) for (let p of m) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["", "xsd:string"]};
