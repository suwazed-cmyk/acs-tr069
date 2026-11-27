// Provision: universal — aman untuk semua merek (TR-098)
// Refresh parameter monitoring (wildcard) + set ManagementServer.
// Pasang lewat preset yang berjalan di setiap inform.
const now = Date.now(86400000); // cache 1 hari

declare("InternetGatewayDevice.DeviceInfo.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ConnectionStatus", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSID", {path: Date.now()});

declare("InternetGatewayDevice.ManagementServer.PeriodicInformEnable",   {path: now, value: now}, {value: true});
declare("InternetGatewayDevice.ManagementServer.PeriodicInformInterval", {path: now, value: now}, {value: 600});
declare("InternetGatewayDevice.ManagementServer.URL",                    {path: now, value: now}, {value: "http://ACS_DOMAIN:7547/"});
