.pragma library

// Cloudflare WARP backend model: the consumer client and Zero Trust alike.
//
// Terms of Service are never accepted on your behalf: until you accept them in
// a terminal, warp-cli answers nothing here and the tab shows its setup steps.

var BASE = ["warp-cli", "--json", "--no-ansi", "--no-paginate"]
var STATUS_ARGS = BASE.concat(["status"])
var SETTINGS_ARGS = BASE.concat(["settings"])
var STATS_ARGS = BASE.concat(["tunnel", "stats"])
var CONNECT_ARGS = ["warp-cli", "--no-ansi", "connect"]
var DISCONNECT_ARGS = ["warp-cli", "--no-ansi", "disconnect"]
var DEVICE = "CloudflareWARP"

var MODES = {
  "warp": "Traffic and DNS",
  "warp+doh": "Traffic and DNS (HTTPS)",
  "warp+dot": "Traffic and DNS (TLS)",
  "tunnel_only": "Traffic only",
  "proxy": "Local proxy",
  "doh": "DNS only (HTTPS)",
  "dot": "DNS only (TLS)"
}

function parseObject(json) {
  var o
  try { o = JSON.parse(json) } catch (e) { return null }
  return o && typeof o === "object" && !(o instanceof Array) ? o : null
}

function modeLabel(mode) { return MODES[mode] || mode }

// DNS-only modes have no tunnel, and proxy mode only carries what asks for it.
function carriesTraffic(mode) { return mode !== "doh" && mode !== "dot" && mode !== "proxy" }

// "RegistrationMissing" -> "Registration missing". Some reasons are objects
// with the name as their only key.
function reasonText(reason) {
  var r = reason
  if (r && typeof r === "object") r = (r instanceof Array) ? "" : Object.keys(r)[0]
  var s = String(r || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
  return s === "" ? "" : s.charAt(0).toUpperCase() + s.slice(1)
}

// `warp-cli settings` -> what the tab shows. Every field has a safe default,
// so a client that renames one loses a row, not the whole tab.
function parseSettings(json) {
  var o = parseObject(json)
  var s = o && o.settings && typeof o.settings === "object" && !(o.settings instanceof Array) ? o.settings : null
  if (!s) return { mode: "", organization: "", split: "", splitCount: 0, locked: false }
  var ips = s.split_tunnel_ips instanceof Array ? s.split_tunnel_ips : []
  var hosts = s.split_tunnel_hosts instanceof Array ? s.split_tunnel_hosts : []
  return {
    mode: typeof s.operation_mode === "string" ? s.operation_mode : "",
    organization: typeof s.organization === "string" ? s.organization : "",
    split: s.split_tunnel_mode === "include" ? "include" : "exclude",
    splitCount: ips.length + hosts.length,
    locked: s.switch_locked === true
  }
}

// `warp-cli tunnel stats` -> { protocol, latency }; "" and 0 when unknown.
function parseStats(json) {
  var o = parseObject(json) || {}
  var ms = Number(o.estimated_latency_ms)
  return {
    protocol: typeof o.protocol === "string" ? o.protocol : "",
    latency: isFinite(ms) && ms > 0 ? Math.round(ms) : 0
  }
}

// -> unified tunnel, or null when the daemon is unreachable or this device was
// never registered (the tab then explains how to set it up).
function parseStatus(statusJson, settingsJson, statsJson) {
  var s = parseObject(statusJson)
  if (!s || typeof s.status !== "string") return null
  var reason = reasonText(s.reason)
  if (s.status !== "Connected" && /registration missing/i.test(reason)) return null

  var up = s.status === "Connected"
  var connecting = s.status === "Connecting"
  var info = parseSettings(settingsJson)
  var tunnelled = up && carriesTraffic(info.mode)
  var full = tunnelled && info.split !== "include"

  var detail = ""
  if (up) detail = [info.organization, modeLabel(info.mode)].filter(function(x) { return x !== "" }).join(" · ")
  else if (connecting) detail = "Connecting"
  else if (s.status !== "Disconnected") detail = reason || s.status

  return {
    id: "warp",
    backend: "warp",
    label: "Cloudflare WARP",
    kind: "warp",
    up: up,
    connecting: connecting,
    device: tunnelled ? DEVICE : "",
    // Exclude mode installs everything *but* the excluded ranges, as dozens of
    // routes in its own table and never a default. The settings know better.
    routes: full ? ["0.0.0.0/0"] : [],
    fullTunnel: full,
    detail: detail,
    info: info,
    stats: tunnelled ? parseStats(statsJson) : { protocol: "", latency: 0 }
  }
}

// One line on what goes through WARP. Split counts are ranges plus hostnames.
function splitSummary(info) {
  if (!info || info.split === "" || !carriesTraffic(info.mode)) return ""
  if (info.split === "include") return "Only " + info.splitCount + (info.splitCount === 1 ? " route" : " routes")
  return info.splitCount === 0 ? "Everything" : "All but " + info.splitCount + (info.splitCount === 1 ? " route" : " routes")
}
