// Provision: tr069-only-tr181 — kembaran tr069-only untuk ONT TR-181 (akar Device.*)
// Prinsip & catatan sama persis dengan tr069-only.js — baca file itu dulu.
// Pasang provision ini HANYA untuk ONT TR-181, jangan dicampur dgn versi TR-098.
const ACS_USER = "acsuser";
const ACS_PASS = "GANTI_PASSWORD_ACS";
const CR_USER  = "acs";
const CR_PASS  = "GANTI_PASSWORD_CR";
const INFORM_INTERVAL = 300;

const now = Date.now(86400000);

declare("Device.ManagementServer.Username",
  {path: now, value: now}, {value: ACS_USER});
declare("Device.ManagementServer.Password",
  {path: now, value: now}, {value: ACS_PASS});
declare("Device.ManagementServer.ConnectionRequestUsername",
  {path: now, value: now}, {value: CR_USER});
declare("Device.ManagementServer.ConnectionRequestPassword",
  {path: now, value: now}, {value: CR_PASS});
declare("Device.ManagementServer.PeriodicInformEnable",
  {path: now, value: now}, {value: true});
declare("Device.ManagementServer.PeriodicInformInterval",
  {path: now, value: now}, {value: INFORM_INTERVAL});
