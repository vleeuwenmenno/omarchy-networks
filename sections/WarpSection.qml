import QtQuick
import "../model/Warp.js" as Warp

// Cloudflare WARP: the switch, what it carries, and a one-click swap with
// Mullvad. Mode and split tunnels are shown, not edited: on Zero Trust the
// organization owns them.
SectionBase {
  id: root

  required property var vpn

  readonly property var tunnel: vpn.tunnelOf("warp")
  readonly property var mullvad: vpn.tunnelOf("mullvad")

  items: {
    var t = tunnel
    var out = []
    if (!t) return out

    out.push({
      type: "toggle", action: "toggle", tunnel: t, glyph: theme.glyphs.warp,
      title: t.label, detail: t.detail,
      checked: t.up || t.connecting, busy: t.connecting
    })
    if (vpn.lastError !== "") out.push({ type: "text", tone: "urgent", text: vpn.lastError })
    if (vpn.warning !== "") out.push({ type: "text", tone: "urgent", text: vpn.warning })
    if (vpn.note !== "") out.push({ type: "text", text: vpn.note })
    if (t.info.locked) out.push({ type: "text", text: "Your organization keeps WARP on; it may refuse to disconnect." })

    var mv = mullvad
    if (mv && !mv.up && (mv.lockedDown || (mv.settings && mv.settings.lockdown)))
      out.push({ type: "text", tone: "urgent", text: "Mullvad's lockdown mode is on: WARP is blocked until you turn it off." })
    else if (mv && mv.up && !t.up && !t.connecting) {
      if (mv.settings && mv.settings.lockdown)
        out.push({ type: "text", text: "Turn off Mullvad's lockdown mode to switch to WARP." })
      else
        out.push({ type: "button", action: "switch", glyph: theme.glyphs.refresh,
                   title: "Switch from Mullvad to WARP", detail: "Disconnects Mullvad first" })
    }

    if (t.info.organization !== "") out.push({ type: "info", label: "Organization", value: t.info.organization })
    if (t.info.mode !== "") out.push({ type: "info", label: "Mode", value: Warp.modeLabel(t.info.mode) })
    var split = Warp.splitSummary(t.info)
    if (split !== "") out.push({ type: "info", label: "Carries", value: split })
    if (t.up && t.stats.protocol !== "") out.push({ type: "info", label: "Protocol", value: t.stats.protocol })
    if (t.up && t.stats.latency > 0) out.push({ type: "info", label: "Latency", value: t.stats.latency + " ms" })
    return out
  }

  onItemActivated: function(item) {
    if (item.action === "toggle") vpn.toggle(item.tunnel)
    else if (item.action === "switch") vpn.switchTunnel(mullvad, tunnel)
  }
}
