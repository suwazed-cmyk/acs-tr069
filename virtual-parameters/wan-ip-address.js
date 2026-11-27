// Virtual Parameter: WANIPAddress
let m = declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {value: 1});
if (m.size) for (let p of m) if (p.value[0]) return {writable: false, value: [p.value[0], "xsd:string"]};
return {writable: false, value: ["0.0.0.0", "xsd:string"]};
