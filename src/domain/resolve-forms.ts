import { handleLimits, hinges as hingeCfg, style } from "@/config"
import { autoHingeCount, hingeZs } from "@/domain/hinges"
import { bandFace, faceDepthMm, innerFace, seatAlongMm, seatDropMm, seatOnFace, type Model, type Pane, type Seg, type V3, type WallFace } from "@/domain/resolve"
import { nicheDepth, rayHit } from "@/domain/enclosure"
import { inwardPerp } from "@/domain/stabilizer"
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

function wallBand(x: number, dir: 1 | -1, h: number, y: number = 0, top: number = style.wallOverMm): V3[] {
  const band = style.wallBandMm
  const over = style.wallOverMm
  return [z0(x, y, -over), z0(x + dir * band, y, -over), z0(x + dir * band, y, h + top), z0(x, y, h + top)]
}

function hardwareCallout(bars: Seg[], text: string): Model["extraLabels"] {
  if (!text) return []
  const arm = bars.filter((bar) => bar.profile === "stabilizer")[1]
  const tube = bars.find((bar) => bar.profile === "tube")
  const host = arm ?? tube
  if (!host) return []
  return [{ at: host.b, text, dy: 16, leader: true, wing: host.wing }]
}

function backAt(x: number, front: number, left: number, right: number): number {
  if (front <= 0) return left
  const t = Math.min(1, Math.max(0, x / front))
  return left + (right - left) * t
}

function fixedPanes(panes: Pane[], role: Pane["role"] = "front"): Pane[] {
  return panes.filter((pane) => pane.kind === "fixed" && pane.role === role)
}

const stabLen = 260

/** Полка по кромке стекла, плечо по стене, пластина внутри грани. */
function layCornerStabilizer(
  bars: Seg[],
  fittings: Model["fittings"],
  junction: { x: number; y: number },
  glassDir: { x: number; y: number },
  wallDir: { x: number; y: number },
  h: number,
  wing?: "right",
  glassRoom = stabLen,
) {
  const glen = Math.hypot(glassDir.x, glassDir.y) || 1
  const reach = Math.min(stabLen, Math.max(80, glassRoom - 8))
  const shelf = {
    x: junction.x + (glassDir.x / glen) * reach,
    y: junction.y + (glassDir.y / glen) * reach,
    z: h,
  }
  const arm = seatOnFace(junction, wallDir, h, Math.min(seatAlongMm, stabLen))
  const joint = { x: junction.x, y: junction.y, z: h }
  bars.push({ a: shelf, b: joint, wing, profile: "stabilizer" })
  bars.push({ a: joint, b: arm, wing, profile: "stabilizer" })
  fittings.push({ at: arm, size: style.wallFittingPaper, wing, plate: true, profile: "stabilizer" })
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
  const hosts = fixedPanes(panes)
  const lift = sketch.bar?.lift_drawing_mm ?? style.barLiftMm
  if (mode === "along_180") {
    const bz = h + lift
    bars.push({ a: z0(0, 0, bz), b: z0(total, 0, bz) })
    fittings.push({ at: z0(0, 0, bz), size: style.wallFittingPaper, plate: true }, { at: z0(total, 0, bz), size: style.wallFittingPaper, plate: true })
    for (const host of hosts) fittings.push({ at: z0((host.a.x + host.b.x) / 2, 0, bz), size: style.connectorPaper })
  } else if (mode === "stabilizer") {
    for (const host of hosts) {
      const onLeft = Math.min(host.a.x, host.b.x) < 1
      const onRight = Math.abs(Math.max(host.a.x, host.b.x) - total) < 1
      if (onLeft) layCornerStabilizer(bars, fittings, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, h, undefined, host.width)
      if (onRight) layCornerStabilizer(bars, fittings, { x: total, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, h, undefined, host.width)
    }
  } else if (mode === "wall_90" || mode === "wall_45") {
    const depth = Math.max(280, nicheDepth(sketch))
    for (const host of hosts) {
      const lo = Math.min(host.a.x, host.b.x)
      const hi = Math.max(host.a.x, host.b.x)
      const wallX = Math.abs(lo) <= Math.abs(hi - total) ? 0 : total
      const x = wallX === 0 ? lo + host.width * 0.5 : hi - host.width * 0.5
      if (mode === "wall_90") {
        const bar: Seg = { a: z0(x, 0, h), b: z0(x, depth, h - 18), profile: "tube", angle: 90 }
        bars.push(bar)
        fittings.push({ at: bar.a, size: style.connectorPaper, profile: "flange" }, { at: bar.b, size: style.wallFittingPaper, profile: "flange" })
      } else {
        const run = Math.abs(x - wallX)
        const bar: Seg = { a: z0(x, 0, h), b: z0(wallX, run, h - 18), profile: "tube", angle: 45 }
        bars.push(bar)
        fittings.push({ at: bar.a, size: style.connectorPaper, profile: "flange" }, { at: bar.b, size: style.wallFittingPaper, profile: "flange" })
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
  const label = mode === "along_180" ? "труба" : mode === "wall_90" ? "штанга 90°" : mode === "wall_45" ? "штанга 45°" : mode === "stabilizer" ? "стабилизатор" : ""
  const flush = mode === "stabilizer" || mode === "wall_90" || mode === "wall_45"
  const wallFaces: WallFace[] = []
  if (mode === "wall_90") {
    const depth = Math.max(280, nicheDepth(sketch))
    const cap = 52
    wallFaces.push({ points: innerFace({ x: 0, y: 0 }, { x: 0, y: 1 }, h, depth, cap) })
    wallFaces.push({ points: innerFace({ x: total, y: 0 }, { x: 0, y: 1 }, h, depth, cap) })
    wallFaces.push({ points: bandFace({ x: 0, y: depth }, { x: total, y: depth }, h, cap) })
  } else if (mode === "wall_45") {
    for (const bar of bars) {
      if (bar.profile !== "tube") continue
      const wallX = Math.abs(bar.b.x) < 1 ? 0 : total
      wallFaces.push({ points: innerFace({ x: wallX, y: 0 }, { x: 0, y: 1 }, h, Math.max(bar.b.y, 80), 40) })
    }
  } else if (mode === "stabilizer") {
    for (const wallX of [0, total]) {
      const lands = bars.filter((bar) => Math.abs(bar.b.x - wallX) < 1.5 && bar.b.y > 20)
      if (!lands.length) continue
      const reach = Math.max(faceDepthMm, ...lands.map((bar) => bar.b.y + 120))
      wallFaces.push({ points: innerFace({ x: wallX, y: 0 }, { x: 0, y: 1 }, h, reach) })
    }
  }
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(0, -1, h, 0, flush ? 0 : style.wallOverMm), wallBand(total, 1, h, 0, flush ? 0 : style.wallOverMm), ...extraWalls],
    wallFaces,
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: mode === "along_180"
      ? (label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 8 }] : [])
      : hardwareCallout(bars, label),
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
      labelAt: z0((x0 + x1) / 2, 0, h * 0.58),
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
  } else if (mode === "stabilizer") {
    layCornerStabilizer(bars, fittings, { x: 0, y: left }, { x: 0, y: -1 }, { x: 1, y: 0 }, h, undefined, left)
    layCornerStabilizer(bars, fittings, { x: frontSum, y: right }, { x: 0, y: -1 }, { x: -1, y: 0 }, h, "right", right)
  } else if (mode === "wall_90" || mode === "wall_45") {
    const doorLo = doorPane ? Math.min(doorPane.a.x, doorPane.b.x) : -1
    const doorHi = doorPane ? Math.max(doorPane.a.x, doorPane.b.x) : -1
    if (mode === "wall_90") {
      for (const host of panes.filter((pane) => pane.kind === "fixed" && pane.role === "front")) {
        const lo = Math.min(host.a.x, host.b.x)
        const hi = Math.max(host.a.x, host.b.x)
        const wallX = Math.abs(lo) <= Math.abs(hi - frontSum) ? 0 : frontSum
        const x = Math.abs(lo - wallX) < 1 || Math.abs(hi - wallX) < 1
          ? (wallX === 0 ? lo + host.width * 0.5 : hi - host.width * 0.5)
          : (lo + hi) / 2
        if (x > doorLo + 1 && x < doorHi - 1) continue
        const y = backAt(x, frontSum, left, right)
        const end = { x, y, z: h - seatDropMm }
        bars.push({ a: z0(x, 0, h), b: end, profile: "tube", angle: 90 })
        fittings.push({ at: z0(x, 0, h), size: style.connectorPaper, profile: "flange" }, { at: end, size: style.wallFittingPaper, plate: true, profile: "flange" })
      }
    } else {
      for (const host of panes.filter((pane) => pane.kind === "fixed" && pane.role !== "front")) {
        const rise = Math.min(host.b.y * 0.45, Math.max(host.width * 0.3, host.b.y - 200))
        const y0 = host.b.y - rise
        const inward = host.role === "right" ? -1 : 1
        const xHit = host.a.x + inward * rise
        if (y0 < 180) continue
        const wing = host.role === "right" ? "right" as const : undefined
        const bar: Seg = { a: z0(host.a.x, y0, h), b: { x: xHit, y: host.b.y, z: h - seatDropMm }, wing, profile: "tube", angle: 45 }
        bars.push(bar)
        fittings.push({ at: bar.a, size: style.connectorPaper, wing, profile: "flange" }, { at: bar.b, size: style.wallFittingPaper, plate: true, wing, profile: "flange" })
      }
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
  const label = mode === "along_180" ? "труба" : mode === "wall_90" ? "штанга 90°" : mode === "wall_45" ? "штанга 45°" : mode === "stabilizer" ? "стабилизатор" : ""
  const flush = mode === "stabilizer" || mode === "wall_90" || mode === "wall_45"
  const rightWalls = [wallBand(frontSum, 1, h, right, flush ? 0 : style.wallOverMm)]
  const wallFaces: WallFace[] = flush
    ? [{ points: bandFace({ x: 0, y: left }, { x: frontSum, y: right }, h), farWing: "right" }]
    : []
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(0, -1, h, left, flush ? 0 : style.wallOverMm), ...extraWalls],
    wallFaces,
    rightWalls,
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: mode === "along_180"
      ? (label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 7 }] : [])
      : hardwareCallout(bars, label),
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
  const backWall = { a: { x: left.b.x, y: left.b.y }, b: { x: rightPane.b.x, y: rightPane.b.y } }
  const interior = { x: frontSum / 2, y: 20 }
  if (mode === "along_180") {
    const bz = h + (sketch.bar?.lift_drawing_mm ?? style.barLiftMm)
    bars.push({ a: { ...left.b, z: bz }, b: { ...left.a, z: bz } })
    bars.push({ a: z0(0, 0, bz), b: z0(frontSum, 0, bz) })
    bars.push({ a: { ...rightPane.a, z: bz }, b: { ...rightPane.b, z: bz }, wing: "right" })
    fittings.push(
      { at: { ...left.b, z: bz }, size: style.wallFittingPaper, plate: true },
      { at: { ...rightPane.b, z: bz }, size: style.wallFittingPaper, plate: true, wing: "right" },
      { at: { x: (left.a.x + left.b.x) / 2, y: (left.a.y + left.b.y) / 2, z: bz }, size: style.connectorPaper },
      { at: { x: (rightPane.a.x + rightPane.b.x) / 2, y: (rightPane.a.y + rightPane.b.y) / 2, z: bz }, size: style.connectorPaper, wing: "right" },
    )
    for (const host of panes.filter((pane) => pane.role === "front" && pane.kind === "fixed")) {
      fittings.push({ at: z0((host.a.x + host.b.x) / 2, 0, bz), size: style.connectorPaper })
    }
  } else if (mode === "stabilizer") {
    const back = { x: rightPane.b.x - left.b.x, y: rightPane.b.y - left.b.y }
    const bl = Math.hypot(back.x, back.y) || 1
    layCornerStabilizer(bars, fittings, left.b, { x: left.a.x - left.b.x, y: left.a.y - left.b.y }, { x: back.x / bl, y: back.y / bl }, h, undefined, left.width)
    layCornerStabilizer(bars, fittings, rightPane.b, { x: rightPane.a.x - rightPane.b.x, y: rightPane.a.y - rightPane.b.y }, { x: -back.x / bl, y: -back.y / bl }, h, "right", rightPane.width)
  } else if (mode === "wall_90" || mode === "wall_45") {
    for (const host of [left, rightPane]) {
      const inward = inwardPerp(host, interior)
      const ux = (host.b.x - host.a.x) / host.width
      const uy = (host.b.y - host.a.y) / host.width
      const wing = host.role === "right" ? "right" as const : undefined
      const along = mode === "wall_90" ? 0.62 : 0.5
      const origin = { x: host.b.x + (host.a.x - host.b.x) * along, y: host.b.y + (host.a.y - host.b.y) * along }
      const dir = mode === "wall_45"
        ? { x: ux * Math.SQRT1_2 + inward.x * Math.SQRT1_2, y: uy * Math.SQRT1_2 + inward.y * Math.SQRT1_2 }
        : inward
      const hit = rayHit(origin, dir, [backWall])
      if (!hit) continue
      const run = Math.hypot(hit.x - origin.x, hit.y - origin.y)
      if (run < host.width * 0.22) continue
      const bar: Seg = { a: z0(origin.x, origin.y, h), b: { x: hit.x, y: hit.y, z: h - seatDropMm }, wing, profile: "tube", angle: mode === "wall_90" ? 90 : 45 }
      bars.push(bar)
      fittings.push({ at: bar.a, size: style.connectorPaper, wing, profile: "flange" }, { at: bar.b, size: style.wallFittingPaper, plate: true, wing, profile: "flange" })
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
  const flush = mode === "stabilizer" || mode === "wall_90" || mode === "wall_45"
  const rightWalls = [wallBand(rightPane.b.x, 1, h, rightPane.b.y, flush ? 0 : style.wallOverMm)]
  const wallFaces: WallFace[] = flush
    ? [{ points: bandFace(left.b, rightPane.b, h), farWing: "right" }]
    : []
  const label = mode === "along_180" ? "труба" : mode === "wall_90" ? "штанга 90°" : mode === "wall_45" ? "штанга 45°" : mode === "stabilizer" ? "стабилизатор" : ""
  return {
    depthSign: -1,
    height: h,
    panes,
    walls: [wallBand(left.b.x, -1, h, left.b.y, flush ? 0 : style.wallOverMm), ...extraWalls],
    wallFaces,
    rightWalls,
    hinges: placed?.hinges ?? [],
    handle: placed?.handle ?? null,
    swingArrow: placed?.swingArrow ?? null,
    joint: placed?.joint ?? null,
    grips: placed?.handle && placed.handle.type !== "knob" ? [{ a: placed.handle.gripA, b: placed.handle.gripB }] : [],
    bars,
    fittings,
    dims,
    extraLabels: mode === "along_180"
      ? (label && bars[0] ? [{ at: { x: (bars[0].a.x + bars[0].b.x) / 2, y: (bars[0].a.y + bars[0].b.y) / 2, z: h }, text: label, dy: 6 }] : [])
      : hardwareCallout(bars, label),
  }
}
