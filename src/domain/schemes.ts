import { doorMinMm, frontTotal } from "@/domain/l-scheme"
import type { Panel, Side, Sketch } from "@/domain/types"

export type NicheScheme = "door" | "door-fixed" | "fixed-door" | "fixed-door-fixed"
export type UScheme = "center" | "left" | "right" | "full"
export type TrapScheme = "full" | "door-fixed" | "fixed-door"

function swingOf(sketch: Sketch) {
  return sketch.front.panels.find((panel) => panel.swing)?.swing
}

function doorPanel(width: number, hinge: Side, angle: 90 | 135 | 180, direction: "out" | "in"): Panel {
  return { kind: "door", width, swing: { hinge_edge: hinge, direction, angle } }
}

export function nicheScheme(sketch: Sketch): NicheScheme {
  const panels = sketch.front.panels
  if (panels.length >= 3 && panels.filter((panel) => panel.kind === "fixed").length >= 2) return "fixed-door-fixed"
  if (panels.length === 1 || panels.every((panel) => panel.kind === "door")) return "door"
  return panels[0]?.kind === "door" ? "door-fixed" : "fixed-door"
}

export function nicheAngle(sketch: Sketch, hinge: Side): 90 | 180 {
  const panels = sketch.front.panels
  const index = panels.findIndex((panel) => panel.kind === "door")
  const neighbor = hinge === "left" ? panels[index - 1] : panels[index + 1]
  return neighbor?.kind === "fixed" ? 180 : 90
}

export function applyNicheScheme(sketch: Sketch, scheme: NicheScheme): Sketch {
  const total = Math.max(frontTotal(sketch), doorMinMm + (scheme === "door" ? 0 : scheme === "fixed-door-fixed" ? 2 : 1))
  const prev = swingOf(sketch)
  const direction = prev?.direction ?? "out"
  const doorWidth = sketch.front.panels.find((panel) => panel.kind === "door")?.width
  let panels: Panel[]
  if (scheme === "door") {
    panels = [doorPanel(total, "left", 90, direction)]
  } else if (scheme === "fixed-door-fixed") {
    const door = Math.min(Math.max(doorWidth ?? Math.round(total * 0.5), doorMinMm), total - 2)
    const rest = total - door
    const left = Math.max(1, Math.floor(rest / 2))
    panels = [
      { kind: "fixed", width: left },
      doorPanel(door, "left", 180, direction),
      { kind: "fixed", width: rest - left },
    ]
  } else {
    const fixed = Math.min(Math.max(sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? Math.round(total * 0.4), 1), total - doorMinMm)
    const door = total - fixed
    const hinge: Side = scheme === "door-fixed" ? "left" : "right"
    const doorPane = doorPanel(door, hinge, 90, direction)
    const fixedPane: Panel = { kind: "fixed", width: fixed }
    panels = scheme === "door-fixed" ? [doorPane, fixedPane] : [fixedPane, doorPane]
  }
  const bar = scheme === "door" && sketch.bar?.mode && sketch.bar.mode !== "none" ? { ...sketch.bar, mode: "none" as const } : sketch.bar
  return { ...sketch, layout: "niche", bar, front: { ...sketch.front, panels, wall_left: true, wall_right: true }, return: undefined, right: undefined }
}

export function scaleNiche(sketch: Sketch, total: number): Sketch {
  const scheme = nicheScheme(sketch)
  const next = applyNicheScheme({ ...sketch, front: { ...sketch.front, panels: sketch.front.panels.map((panel) => ({ ...panel })) } }, scheme)
  const current = frontTotal(next)
  if (current === total || current <= 0) return next
  const factor = total / current
  const widths = next.front.panels.map((panel) => Math.max(panel.kind === "door" ? doorMinMm : 1, Math.round(panel.width * factor)))
  const drift = total - widths.reduce((sum, width) => sum + width, 0)
  const doorAt = next.front.panels.findIndex((panel) => panel.kind === "door")
  widths[doorAt] = Math.max(doorMinMm, widths[doorAt] + drift)
  const panels = next.front.panels.map((panel, index) => ({ ...panel, width: widths[index] }))
  return { ...next, front: { ...next.front, panels } }
}

export function uScheme(sketch: Sketch): UScheme {
  const panels = sketch.front.panels
  if (panels.length === 1 || panels.every((panel) => panel.kind === "door")) return "full"
  if (panels.filter((panel) => panel.kind === "fixed").length >= 2) return "center"
  return panels[0]?.kind === "door" ? "left" : "right"
}

export function uAngle(sketch: Sketch, hinge: Side): 90 | 180 {
  const panels = sketch.front.panels
  const index = panels.findIndex((panel) => panel.kind === "door")
  const neighbor = hinge === "left" ? panels[index - 1] : panels[index + 1]
  return neighbor?.kind === "fixed" ? 180 : 90
}

export function applyUScheme(sketch: Sketch, scheme: UScheme): Sketch {
  const total = Math.max(frontTotal(sketch), doorMinMm + (scheme === "full" ? 0 : scheme === "center" ? 2 : 1))
  const prev = swingOf(sketch)
  const direction = prev?.direction ?? "out"
  const doorWidth = sketch.front.panels.find((panel) => panel.kind === "door")?.width
  let panels: Panel[]
  if (scheme === "full") panels = [doorPanel(total, "left", 90, direction)]
  else if (scheme === "center") {
    const door = Math.min(Math.max(doorWidth ?? Math.round(total * 0.5), doorMinMm), total - 2)
    const rest = total - door
    const left = Math.max(1, Math.floor(rest / 2))
    panels = [
      { kind: "fixed", width: left },
      doorPanel(door, "left", 180, direction),
      { kind: "fixed", width: rest - left },
    ]
  } else {
    const fixed = Math.min(Math.max(sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? Math.round(total * 0.4), 1), total - doorMinMm)
    const door = total - fixed
    const hinge: Side = scheme === "left" ? "left" : "right"
    const doorPane = doorPanel(door, hinge, 90, direction)
    const fixedPane: Panel = { kind: "fixed", width: fixed }
    panels = scheme === "left" ? [doorPane, fixedPane] : [fixedPane, doorPane]
  }
  const left = sketch.return?.panels[0]?.width ?? 900
  const right = sketch.right?.panels[0]?.width ?? left
  return {
    ...sketch,
    layout: "U",
    front: { ...sketch.front, panels, wall_left: false, wall_right: false },
    return: { panels: [{ kind: "fixed", width: left }], wall_far: true },
    right: { panels: [{ kind: "fixed", width: right }] },
  }
}

export function trapScheme(sketch: Sketch): TrapScheme {
  const panels = sketch.front.panels
  if (panels.length < 2 || panels.every((panel) => panel.kind === "door")) return "full"
  return panels[0]?.kind === "door" ? "door-fixed" : "fixed-door"
}

export function trapAngle(sketch: Sketch, hinge: Side): 135 | 180 {
  const panels = sketch.front.panels
  const index = panels.findIndex((panel) => panel.kind === "door")
  const neighbor = hinge === "left" ? panels[index - 1] : panels[index + 1]
  return neighbor?.kind === "fixed" ? 180 : 135
}

export function applyTrapScheme(sketch: Sketch, scheme: TrapScheme): Sketch {
  const total = Math.max(frontTotal(sketch), doorMinMm + (scheme === "full" ? 0 : 1))
  const prev = swingOf(sketch)
  const direction = prev?.direction ?? "out"
  let panels: Panel[]
  if (scheme === "full") panels = [doorPanel(total, "left", 135, direction)]
  else {
    const fixed = Math.min(Math.max(sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? Math.round(total * 0.3), 1), total - doorMinMm)
    const door = total - fixed
    const hinge: Side = scheme === "door-fixed" ? "left" : "right"
    const doorPane = doorPanel(door, hinge, 135, direction)
    const fixedPane: Panel = { kind: "fixed", width: fixed }
    panels = scheme === "door-fixed" ? [doorPane, fixedPane] : [fixedPane, doorPane]
  }
  return {
    ...sketch,
    layout: "trapezoid",
    front: { ...sketch.front, panels },
    trapezoid: {
      leftAlong: sketch.trapezoid?.leftAlong ?? 800,
      rightAlong: sketch.trapezoid?.rightAlong ?? sketch.trapezoid?.leftAlong ?? 800,
    },
    return: undefined,
    right: undefined,
  }
}

export function setHingeSide(sketch: Sketch, hinge: Side): Sketch {
  const angle = sketch.layout === "trapezoid"
    ? trapAngle(sketch, hinge)
    : sketch.layout === "U"
      ? uAngle(sketch, hinge)
      : nicheAngle(sketch, hinge)
  const panels = sketch.front.panels.map((panel) => panel.kind === "door" && panel.swing
    ? { ...panel, swing: { ...panel.swing, hinge_edge: hinge, angle } }
    : panel)
  return { ...sketch, front: { ...sketch.front, panels } }
}
