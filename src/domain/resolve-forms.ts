import { handleLimits, hinges as hingeCfg, style } from "@/config"
import { autoHingeCount, hingeZs } from "@/domain/hinges"
import type { Model, Pane, Seg, V3 } from "@/domain/resolve"
import { outwardPerp, stabilizerParts } from "@/domain/stabilizer"
import type { Sketch, Side } from "@/domain/types"

const z0 = (x: number, y: number, z: number): V3 => ({ x, y, z })
const C45 = Math.cos(Math.PI / 4)

export function sideDepth(along: number): number {
  return along * C45
}

type Part = Partial<Model> & Pick<Model, "depthSign" | "height" | "panes">

function hingeCount(sketch: Sketch, width: number): number {
  if (sketch.hinges_count === "auto" || sketch.hinges_count == null) return autoHingeCount(width, sketch.height)
  return sketch.hinges_count
}

function barOffset(spec: Sketch["handle"]): number {
  const length = spec?.length ?? handleLimits.defaultLength
  const type = spec?.type ?? "horizontal"
  if (type === "horizontal" && !spec?.edge_manual) return length / 2 + handleLimits.edgeOffset
  if (typeof spec?.edge_offset === "number") return spec.edge_offset
  return handleLimits.edgeOffset
}

function placeDoor(sketch: Sketch, door: Pane, hingeEdge: Side, y = 0): { hinges: V3[]; handle: Model["handle"]; swingArrow: Model["swingArrow"]; joint: Seg; meetX: number } {
  const hingeX = hingeEdge === "left" ? door.a.x : door.b.x
  const meetX = hingeEdge === "left" ? door.b.x : door.a.x
  const h = sketch.height
  const count = hingeCount(sketch, door.width)
  const offset = sketch.hinges?.offset_from_edges ?? hingeCfg.offsetFromEdgesMm
  const hinges = hingeZs(h, count, offset).map((z) => z0(hingeX, y, z))
  const spec = sketch.handle
  const type = spec?.type ?? "horizontal"
  const into = hingeEdge === "left" ? -1 : 1
  const edge = barOffset(spec)
  const zc = typeof spec?.center_height === "number" ? spec.center_height : handleLimits.centerHeight
  const span = Math.abs(door.b.x - door.a.x)
  const half = type === "horizontal" ? (spec?.length ?? handleLimits.defaultLength) / 2 : 0
  let centerX = meetX + into * edge
  if (span >= half * 2 + 24) {
    const lo = Math.min(door.a.x, door.b.x) + half + 12
    const hi = Math.max(door.a.x, door.b.x) - half - 12
    centerX = Math.min(hi, Math.max(lo, centerX))
  }
  let handle: Model["handle"]
  if (type === "knob") handle = { type: "knob", at: [z0(centerX, y, zc)] }
  else if (type === "vertical") {
    const length = spec?.length ?? handleLimits.defaultLength
    const a = z0(centerX, y, zc - length / 2)
    const b = z0(centerX, y, zc + length / 2)
    handle = { type, length, a, b, gripA: { ...a, y: y + style.handleDepthMm }, gripB: { ...b, y: y + style.handleDepthMm } }
  } else {
    const length = spec?.length ?? handleLimits.defaultLength
    const a = z0(centerX - length / 2, y, zc)
    const b = z0(centerX + length / 2, y, zc)
    handle = { type: "horizontal", length, a, b, gripA: { ...a, y: y + style.handleDepthMm }, gripB: { ...b, y: y + style.handleDepthMm } }
  }
  const out = (sketch.front.panels.find((panel) => panel.kind === "door")?.swing?.direction ?? "out") === "out"
  const swingArrow: Model["swingArrow"] = {
    from: z0(hingeX + (meetX - hingeX) * 0.22, y, h * 0.72),
    to: z0(hingeX + (meetX - hingeX) * 0.78, y, h * 0.72),
    labelAt: z0((hingeX + meetX) / 2, y, h * 0.84),
    label: out ? "наружу" : "внутрь",
  }
  return { hinges, handle, swingArrow, joint: { a: z0(meetX, y, 0), b: z0(meetX, y, h) }, meetX }
}

function swingCallouts(dims: Model["dims"], placed: ReturnType<typeof placeDoor> | null) {
  const handle = placed?.handle
  if (!handle || handle.type === "knob") return
  const center = { x: (handle.a.x + handle.b.x) / 2, y: handle.a.y, z: (handle.a.z + handle.b.z) / 2 }
  dims.push({ a: handle.a, b: handle.b, text: String(handle.length), offset: 16, along: 0.5 })
  dims.push({ a: z0(center.x, center.y, 0), b: z0(center.x, center.y, center.z), text: String(Math.round(center.z)), offset: 8, along: 0.28 })
  dims.push({ a: z0(placed.meetX, center.y, center.z - 90), b: z0(center.x, center.y, center.z - 90), text: String(Math.round(Math.abs(center.x - placed.meetX))), offset: 8 })
}

function wallBand(x: number, dir: 1 | -1, h: number, y = 0): V3[] {
  const band = style.wallBandMm
  const over = style.wallOverMm
  return [z0(x, y, -over), z0(x + dir * band, y, -over), z0(x + dir * band, y, h + over), z0(x, y, h + over)]
}

function stub(x: number, y: number, h: number): V3[] {
  const half = 34
  return [z0(x - half, y, h - 70), z0(x + half, y, h - 70), z0(x + half, y, h + 36), z0(x - half, y, h + 36)]
}

function fixedPanes(panes: Pane[], role: Pane["role"] = "front"): Pane[] {
  return panes.filter((pane) => pane.kind === "fixed" && pane.role === role)
}

function pushStabilizer(
  bars: Seg[],
  fittings: Model["fittings"],
  walls: V3[][],
  host: Pane,
  h: number,
  perp: { x: number; y: number },
  awayFrom?: { x: number; y: number },
) {
  const parts = stabilizerParts(host, h, perp, awayFrom)
  const wing = host.role === "right" ? "right" as const : undefined
  bars.push(
    { a: parts.alongA, b: parts.bend, wing, profile: "stabilizer" },
    { a: parts.bend, b: parts.armEnd, wing, profile: "stabilizer" },
  )
  fittings.push({ at: parts.armEnd, size: style.wallFittingPaper, wing, plate: true })
  walls.push(stub(parts.armEnd.x, parts.armEnd.y, h))
}

export function nichePartial(sketch: Sketch): Part {
  const h = sketch.height
  const panels = sketch.front.panels
  const panes: Pane[] = []
  let cursor = 0
  for (const panel of panels) {
    const x0 = cursor
    const x1 = cursor + panel.width
    cursor = x1
    panes.push({
      id: `front-${panes.length}`,
      kind: panel.kind,
      role: "front",
      a: z0(x0, 0, 0),
      b: z0(x1, 0, 0),
      width: panel.width,
      label: `${panel.kind === "door" ? "дверь" : "глухая"} ${panel.width}`,
      labelAt: z0((x0 + x1) / 2, 0, h * 0.78),
    })
  }
  const total = cursor
  const door = panels.find((panel) => panel.kind === "door")
  const doorPane = panes.find((pane) => pane.kind === "door")
  const hingeEdge = door?.swing?.hinge_edge ?? "left"
  const placed = door && doorPane ? placeDoor(sketch, doorPane, hingeEdge) : null
  const bars: Seg[] = []
  const fittings: Model["fittings"] = []
  const extraWalls: V3[][] = []
  const mode = sketch.bar?.mode ?? "none"
  const reach = Math.min(sketch.bar?.wall_distance && sketch.bar.wall_distance > 0 ? sketch.bar.wall_distance : 360, 420)
  const hosts = fixedPanes(panes)
  if (mode === "wall_90" || mode === "wall_45" || mode === "stabilizer") {
    for (const host of hosts) {
      const mid = (host.a.x + host.b.x) / 2
      if (mode === "stabilizer") {
        const doorEdge = doorPane && (Math.abs(host.a.x - doorPane.b.x) < 1 || Math.abs(host.b.x - doorPane.a.x) < 1)
          ? { x: Math.abs(host.a.x - (doorPane?.b.x ?? 0)) < Math.abs(host.b.x - (doorPane?.a.x ?? 0)) ? host.a.x : host.b.x, y: 0 }
          : undefined
        pushStabilizer(bars, fittings, extraWalls, host, h, { x: 0, y: 1 }, doorEdge)
      } else if (mode === "wall_90") {
        const bar = { a: z0(mid, 0, h), b: z0(mid, Math.min(reach, 360), h) }
        bars.push(bar)
        fittings.push({ at: bar.a, size: style.connectorPaper }, { at: bar.b, size: style.wallFittingPaper })
        extraWalls.push(stub(bar.b.x, bar.b.y, h))
      } else {
        const toward = host.a.x < total / 2 ? -1 : 1
        const run = Math.min(120, Math.max(70, host.width * 0.45))
        const bar = { a: z0(mid, 0, h), b: z0(mid + toward * run, run, h) }
        bars.push(bar)
        fittings.push({ at: bar.a, size: style.connectorPaper }, { at: bar.b, size: style.wallFittingPaper })
        extraWalls.push(stub(bar.b.x, bar.b.y, h))
      }
    }
  }
  const dims: Model["dims"] = []
  let x = 0
  for (const panel of panels) {
    dims.push({ a: z0(x, 0, 0), b: z0(x + panel.width, 0, 0), text: String(panel.width), offset: -14 })
    x += panel.width
  }
  dims.push({ a: z0(0, 0, 0), b: z0(total, 0, 0), text: String(total), offset: -26 })
  dims.push({ a: z0(total + style.wallBandMm, 0, 0), b: z0(total + style.wallBandMm, 0, h), text: String(h), offset: -14 })
  swingCallouts(dims, placed)
  const label = mode === "wall_90" ? "штанга 90°" : mode === "wall_45" ? "штанга 45°" : mode === "stabilizer" ? "стабилизатор" : ""
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(0, -1, h), wallBand(total, 1, h), ...extraWalls],
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 8 }] : [],
  }
}

export function uPartial(sketch: Sketch): Part {
  const h = sketch.height
  const front = sketch.front.panels
  const left = sketch.return?.panels[0]?.width ?? 900
  const right = sketch.right?.panels[0]?.width ?? left
  const frontSum = front.reduce((sum, panel) => sum + panel.width, 0)
  const panes: Pane[] = []
  let cursor = 0
  for (const panel of front) {
    const x0 = cursor
    const x1 = cursor + panel.width
    cursor = x1
    panes.push({
      id: `front-${panes.length}`,
      kind: panel.kind,
      role: "front",
      a: z0(x0, 0, 0),
      b: z0(x1, 0, 0),
      width: panel.width,
      label: `${panel.kind === "door" ? "дверь" : "глухая"} ${panel.width}`,
      labelAt: z0((x0 + x1) / 2, 0, h * 0.78),
    })
  }
  panes.push({
    id: "return-0",
    kind: "fixed",
    role: "return",
    a: z0(0, 0, 0),
    b: z0(0, left, 0),
    width: left,
    label: `глухая ${left}`,
    labelAt: z0(0, left * 0.38, h * 0.36),
  })
  panes.push({
    id: "right-0",
    kind: "fixed",
    role: "right",
    a: z0(frontSum, 0, 0),
    b: z0(frontSum, right, 0),
    width: right,
    label: `глухая ${right}`,
    labelAt: z0(frontSum, right * 0.38, h * 0.36),
  })
  const door = front.find((panel) => panel.kind === "door")
  const doorPane = panes.find((pane) => pane.kind === "door")
  const hingeEdge = door?.swing?.hinge_edge ?? "left"
  const placed = door && doorPane ? placeDoor(sketch, doorPane, hingeEdge) : null
  const bz = h + (sketch.bar?.lift_drawing_mm ?? style.barLiftMm)
  const mode = sketch.bar?.mode ?? "none"
  const bars: Seg[] = []
  const fittings: Model["fittings"] = []
  const extraWalls: V3[][] = []
  if (mode === "along_180") {
    bars.push({ a: z0(0, left, bz), b: z0(0, 0, bz) })
    bars.push({ a: z0(0, 0, bz), b: z0(frontSum, 0, bz) })
    bars.push({ a: z0(frontSum, 0, bz), b: z0(frontSum, right, bz), wing: "right" })
    fittings.push(
      { at: z0(0, left, bz), size: style.wallFittingPaper },
      { at: z0(frontSum, right, bz), size: style.wallFittingPaper, wing: "right" },
      { at: z0(0, left / 2, bz), size: style.connectorPaper },
      { at: z0(frontSum, right / 2, bz), size: style.connectorPaper, wing: "right" },
    )
  } else if (mode === "wall_90") {
    const depth = Math.min(sketch.bar?.wall_distance ?? 320, 360)
    for (const host of [panes.find((pane) => pane.role === "return")!, panes.find((pane) => pane.role === "right")!]) {
      const along = host.b.y * 0.62
      const perp = host.role === "right" ? -depth : depth
      const bar: Seg = { a: z0(host.a.x, along, h), b: z0(host.a.x + perp, along, h), wing: host.role === "right" ? "right" : undefined }
      bars.push(bar)
      fittings.push({ at: bar.a, size: style.connectorPaper, wing: bar.wing }, { at: bar.b, size: style.wallFittingPaper, wing: bar.wing })
      if (host.role !== "right") extraWalls.push(stub(bar.b.x, bar.b.y, h))
    }
  } else if (mode === "stabilizer") {
    const interior = { x: frontSum / 2, y: 40 }
    for (const host of [panes.find((pane) => pane.role === "return")!, panes.find((pane) => pane.role === "right")!]) {
      const bucket = host.role === "right" ? [] : extraWalls
      pushStabilizer(bars, fittings, bucket, host, h, outwardPerp(host, interior), { x: host.a.x, y: 0 })
    }
  }
  const dims: Model["dims"] = []
  let x = 0
  for (const panel of front) {
    dims.push({ a: z0(x, 0, 0), b: z0(x + panel.width, 0, 0), text: String(panel.width), offset: -14 })
    x += panel.width
  }
  dims.push({ a: z0(0, 0, 0), b: z0(frontSum, 0, 0), text: String(frontSum), offset: -28 })
  dims.push({ a: z0(0, 0, 0), b: z0(0, left, 0), text: String(left), offset: 16, along: 0.7 })
  dims.push({ a: z0(frontSum, 0, 0), b: z0(frontSum, right, 0), text: String(right), offset: -16, along: 0.7, wing: "right" })
  dims.push({ a: z0(-style.wallBandMm, left, 0), b: z0(-style.wallBandMm, left, h), text: String(h), offset: 14 })
  swingCallouts(dims, placed)
  const label = mode === "along_180" ? "труба" : mode === "wall_90" ? "штанга 90°" : mode === "stabilizer" ? "стабилизатор" : ""
  const rightWalls = [wallBand(frontSum, 1, h, right)]
  if (mode === "stabilizer") {
    const arm = bars.filter((bar) => bar.wing === "right" && bar.profile === "stabilizer").at(-1)
    if (arm) rightWalls.push(stub(arm.b.x, arm.b.y, h))
  } else {
    for (const bar of bars) {
      if (bar.wing === "right") rightWalls.push(stub(bar.b.x, bar.b.y, h))
    }
  }
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(0, -1, h, left), ...extraWalls],
    rightWalls,
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 7 }] : [],
  }
}

export function trapezoidPartial(sketch: Sketch): Part {
  const h = sketch.height
  const leftAlong = sketch.trapezoid?.leftAlong ?? 800
  const rightAlong = sketch.trapezoid?.rightAlong ?? leftAlong
  const front = sketch.front.panels
  const frontSum = front.reduce((sum, panel) => sum + panel.width, 0) || 700
  const panes: Pane[] = []
  let cursor = 0
  for (const panel of front) {
    const x0 = cursor
    const x1 = cursor + panel.width
    cursor = x1
    panes.push({
      id: `front-${panes.length}`,
      kind: panel.kind,
      role: "front",
      a: z0(x0, 0, 0),
      b: z0(x1, 0, 0),
      width: panel.width,
      label: `${panel.kind === "door" ? "дверь" : "глухая"} ${panel.width}`,
      labelAt: z0((x0 + x1) / 2, 0, h * 0.78),
    })
  }
  panes.push({
    id: "return-0",
    kind: "fixed",
    role: "return",
    a: z0(0, 0, 0),
    b: z0(-leftAlong * C45, leftAlong * C45, 0),
    width: leftAlong,
    label: `глухая ${leftAlong}`,
    labelAt: z0(-leftAlong * C45 * 0.68, leftAlong * C45 * 0.68, h * 0.55),
  })
  panes.push({
    id: "right-0",
    kind: "fixed",
    role: "right",
    a: z0(frontSum, 0, 0),
    b: z0(frontSum + rightAlong * C45, rightAlong * C45, 0),
    width: rightAlong,
    label: `глухая ${rightAlong}`,
    labelAt: z0(frontSum + rightAlong * C45 * 0.68, rightAlong * C45 * 0.68, h * 0.55),
  })
  const door = front.find((panel) => panel.kind === "door")
  const doorPane = panes.find((pane) => pane.kind === "door")
  const hingeEdge = door?.swing?.hinge_edge ?? "left"
  const placed = door && doorPane ? placeDoor(sketch, doorPane, hingeEdge) : null
  const mode = sketch.bar?.mode ?? "none"
  const bars: Seg[] = []
  const fittings: Model["fittings"] = []
  const extraWalls: V3[][] = []
  const left = panes.find((pane) => pane.role === "return")!
  const rightPane = panes.find((pane) => pane.role === "right")!
  if (mode === "wall_90") {
    for (const host of [left, rightPane]) {
      const run = Math.min(host.width * 0.55, 280)
      const ux = (host.b.x - host.a.x) / host.width
      const uy = (host.b.y - host.a.y) / host.width
      const a = z0(host.a.x + ux * host.width * 0.15, host.a.y + uy * host.width * 0.15, h)
      const b = z0(a.x + ux * run, a.y + uy * run, h)
      const bar: Seg = { a, b, wing: host.role === "right" ? "right" : undefined }
      bars.push(bar)
      fittings.push({ at: a, size: style.connectorPaper, wing: bar.wing }, { at: b, size: style.wallFittingPaper, wing: bar.wing })
      if (host.role !== "right") extraWalls.push(stub(b.x, b.y, h))
    }
  } else if (mode === "stabilizer") {
    const interior = { x: frontSum / 2, y: 30 }
    for (const host of [left, rightPane]) {
      const bucket = host.role === "right" ? [] : extraWalls
      pushStabilizer(bars, fittings, bucket, host, h, outwardPerp(host, interior), host.a)
    }
  }
  const dims: Model["dims"] = []
  let x = 0
  for (const panel of front) {
    dims.push({ a: z0(x, 0, 0), b: z0(x + panel.width, 0, 0), text: String(panel.width), offset: -16 })
    x += panel.width
  }
  dims.push({ a: left.a, b: left.b, text: String(leftAlong), offset: 20, along: 0.22 })
  dims.push({ a: rightPane.a, b: rightPane.b, text: String(rightAlong), offset: -20, along: 0.22, wing: "right" })
  dims.push({ a: z0(left.b.x, left.b.y, 0), b: z0(left.b.x, left.b.y, h), text: String(h), offset: 18 })
  swingCallouts(dims, placed)
  const rightWalls = [wallBand(rightPane.b.x, 1, h, rightPane.b.y)]
  if (mode === "stabilizer") {
    const arm = bars.filter((bar) => bar.wing === "right" && bar.profile === "stabilizer").at(-1)
    if (arm) rightWalls.push(stub(arm.b.x, arm.b.y, h))
  } else {
    for (const bar of bars) {
      if (bar.wing === "right") rightWalls.push(stub(bar.b.x, bar.b.y, h))
    }
  }
  const label = mode === "wall_90" ? "к стене" : mode === "stabilizer" ? "стабилизатор" : ""
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(left.b.x, -1, h, left.b.y), ...extraWalls],
    rightWalls,
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 6 }] : [],
  }
}
