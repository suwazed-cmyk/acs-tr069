// Provision: default — refresh ringan tiap inform (read-only, tidak men-set apa pun)
declare("InternetGatewayDevice.DeviceInfo.*", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ExternalIPAddress", {path: Date.now()});
declare("InternetGatewayDevice.WANDevice.*.WANConnectionDevice.*.WANPPPConnection.*.ConnectionStatus", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSID", {path: Date.now()});
declare("InternetGatewayDevice.LANDevice.1.Hosts.Host.*", {path: Date.now()});
