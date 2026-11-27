// Virtual Parameter: PPPoEUsername
let m = declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.Username", {value: 1});
if (m.size) for (let p of m) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["", "xsd:string"]};
