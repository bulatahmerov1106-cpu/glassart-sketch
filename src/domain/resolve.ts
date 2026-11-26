import { cornerSlide, handleLimits, hinges as hingeCfg, projection, slide as slideCfg, slideHandle, style } from "@/config"
import { autoHingeCount, hingeZs } from "@/domain/hinges"
import type { Panel, Sketch, Side } from "@/domain/types"

export type V3 = { x: number; y: number; z: number }

export type Pane = {
  kind: "door" | "fixed" | "sliding"
  role: "front" | "return"
  /** Углы лицевой грани: низ-лево, низ-право, верх-право, верх-лево в осях x/y. */
  a: V3
  b: V3
  width: number
  label: string
  labelAt: V3
}

export type Seg = { a: V3; b: V3 }

export type Model = {
  /** −1: глубина влево-вверх, +1: вправо-вверх. */
  depthSign: -1 | 1
  height: number
  panes: Pane[]
  walls: V3[][]
  profile: Seg | null
  joint: Seg | null
  hinges: V3[]
  handle:
    | { type: "horizontal" | "vertical"; a: V3; b: V3; gripA: V3; gripB: V3; length: number }
    | { type: "knob"; at: V3[] }
    | null
  /** Все скобы, включая вторую створку. */
  grips: Seg[]
  swingArrow: { from: V3; to: V3; labelAt: V3; label: string } | null
  slideArrows: Seg[]
  bars: Seg[]
  /** Квадраты в мм бумаги. */
  fittings: { at: V3; size: number; label?: string; labelAt?: "below" | "side" }[]
  cornerJoint: V3 | null
  /** Задняя кромка трека: по ней стоят ролики. */
  track: Seg | null
  /** Передняя кромка трека, сразу за стеклом. */
  trackNear: Seg | null
  /** Трек боковой стороны угловой раздвижной. */
  returnTrack: Seg | null
  returnTrackNear: Seg | null
  rollers: V3[]
  uProfile: Seg | null
  returnUProfile: Seg | null
  altBottom: { kind: "101-A" | "101-2"; seg: Seg }[]
  seals: Seg[]
  dims: { a: V3; b: V3; text: string; offset: number; along?: number; avoidHinges?: boolean }[]
  extraLabels: { at: V3; text: string; dy?: number }[]
  mark449: V3 | null
}

const z0 = (x: number, y: number, z: number): V3 => ({ x, y, z })

export function resolve(sketch: Sketch): Model {
  if (sketch.layout === "L") return resolveL(sketch)
  if (sketch.layout === "walkin") return resolveWalk(sketch)
  if (sketch.layout === "corner_slide") return resolveCorner(sketch)
  return resolveSlide(sketch)
}

function hingeCountFor(sketch: Sketch, doorWidth: number): number {
  if (sketch.hinges_count === "auto" || sketch.hinges_count == null) return autoHingeCount(doorWidth, sketch.height)
  return sketch.hinges_count
}

function resolveL(sketch: Sketch): Model {
  const h = sketch.height
  const side: Side = sketch.return_side ?? "left"
  const depthSign: -1 | 1 = side === "left" ? -1 : 1
  const front = sketch.front.panels
  const ret = sketch.return?.panels[0]
  const frontSum = front.reduce((s, p) => s + p.width, 0)
  const depth = ret?.width ?? 0
  const cornerX = side === "left" ? 0 : frontSum
  const panes: Pane[] = []
  let cursor = 0
  for (const panel of front) {
    const x0 = cursor
    const x1 = cursor + panel.width
    cursor = x1
    panes.push(frontPane(panel, x0, x1, h))
  }
  if (ret) {
    panes.push({
      kind: "fixed",
      role: "return",
      a: z0(cornerX, 0, 0),
      b: z0(cornerX, depth, 0),
      width: depth,
      label: `глухая ${depth}`,
      labelAt: z0(cornerX, depth * 0.52, h * 0.54),
    })
  }

  const door = front.find((p) => p.kind === "door")
  const doorPane = panes.find((p) => p.kind === "door" && p.role === "front")
  const hinges: V3[] = []
  let joint: Seg | null = null
  let handle: Model["handle"] = null
  let swingArrow: Model["swingArrow"] = null

  if (door && doorPane) {
    const hingeEdge = door.swing?.hinge_edge ?? (side === "left" ? "left" : "right")
    const hingeX = hingeEdge === "left" ? doorPane.a.x : doorPane.b.x
    const meetX = hingeEdge === "left" ? doorPane.b.x : doorPane.a.x
    const offset = sketch.hinges?.offset_from_edges ?? hingeCfg.offsetFromEdgesMm
    const count = hingeCountFor(sketch, door.width)
    for (const z of hingeZs(h, count, offset)) hinges.push(z0(hingeX, 0, z))
    joint = { a: z0(meetX, 0, 0), b: z0(meetX, 0, h) }
    handle = swingHandle(sketch, doorPane, hingeEdge, h)
    const out = (door.swing?.direction ?? "out") === "out"
    const inward = !out
    swingArrow = {
      from: z0(hingeX + (meetX - hingeX) * 0.18, inward ? 40 : 0, h * 0.77),
      to: z0(hingeX + (meetX - hingeX) * 0.82, inward ? 40 : 0, h * 0.77),
      labelAt: z0((hingeX + meetX) / 2, 0, h * 0.86),
      label: out ? "наружу" : "внутрь",
    }
  }

  const lift = sketch.bar?.lift_drawing_mm ?? style.barLiftMm
  const bz = h + lift
  const bars: Seg[] = []
  const fittings: Model["fittings"] = []
  let cornerJoint: V3 | null = null
  const mode = sketch.bar?.mode ?? "along_180"

  if (mode === "along_180" && ret) {
    const wallFrontX = side === "left" ? frontSum : 0
    bars.push({ a: z0(wallFrontX, 0, bz), b: z0(cornerX, 0, bz) })
    bars.push({ a: z0(cornerX, 0, bz), b: z0(cornerX, depth, bz) })
    fittings.push({ at: z0(wallFrontX, 0, bz), size: style.wallFittingPaper })
    fittings.push({ at: z0(cornerX, depth, bz), size: style.wallFittingPaper })
    for (const pane of panes.filter((p) => p.kind === "fixed")) {
      const mid = paneMid(pane)
      fittings.push({
        at: z0(mid.x, mid.y, bz),
        size: style.connectorPaper,
        label: "коннектор",
        labelAt: pane.role === "return" ? "side" : "below",
      })
    }
    cornerJoint = z0(cornerX, 0, bz)
  } else if ((mode === "wall_90" || mode === "wall_45") && ret) {
    const fixed = panes.find((p) => p.kind === "fixed")
    if (fixed) {
      const free = fixed.role === "return" ? z0(cornerX, 0, h) : z0(fixed.b.x, 0, h)
      const d = sketch.bar?.wall_distance ?? fixed.width
      if (mode === "wall_90") {
        const end = fixed.role === "return" ? z0(cornerX + d, 0, h) : z0(free.x, d, h)
        bars.push({ a: free, b: end })
        fittings.push({ at: free, size: style.connectorPaper })
        fittings.push({ at: end, size: style.wallFittingPaper })
      } else {
        const end = z0(0, d, h)
        bars.push({ a: free, b: { ...end, x: fixed.role === "return" ? 0 : free.x - d } })
        fittings.push({ at: free, size: style.connectorPaper })
        fittings.push({ at: bars[0].b, size: style.wallFittingPaper })
      }
    }
  }

  const walls: V3[][] = []
  const band = style.wallBandMm
  const over = style.wallOverMm
  if (sketch.front.wall_free_end !== false) {
    const wx = side === "left" ? frontSum : 0
    const dir = side === "left" ? 1 : -1
    walls.push([
      z0(wx, 0, -over),
      z0(wx + dir * band, 0, -over),
      z0(wx + dir * band, 0, h + over),
      z0(wx, 0, h + over),
    ])
  }
  if (sketch.return?.wall_far !== false && ret) {
    const dir = side === "left" ? -1 : 1
    walls.push([
      z0(cornerX, depth, -over),
      z0(cornerX + dir * band, depth, -over),
      z0(cornerX + dir * band, depth, h + over),
      z0(cornerX, depth, h + over),
    ])
  }

  const dims: Model["dims"] = []
  cursor = 0
  for (const panel of front) {
    dims.push({ a: z0(cursor, 0, 0), b: z0(cursor + panel.width, 0, 0), text: String(panel.width), offset: -12 })
    cursor += panel.width
  }
  dims.push({ a: z0(0, 0, 0), b: z0(frontSum, 0, 0), text: String(frontSum), offset: -24 })
  const heightX = side === "left" ? frontSum + style.wallBandMm : -style.wallBandMm
  dims.push({
    a: z0(heightX, 0, 0),
    b: z0(heightX, 0, h),
    text: String(h),
    offset: side === "left" ? -13.5 : 13.5,
  })
  if (ret) {
    dims.push({
      a: z0(cornerX, 0, 0),
      b: z0(cornerX, depth, 0),
      text: String(depth),
      offset: 16,
      along: 0.78,
      avoidHinges: true,
    })
  }
  if (handle && handle.type !== "knob") {
    dims.push({ a: handle.a, b: handle.b, text: String(handle.length), offset: 11 })
  }

  const extraLabels: Model["extraLabels"] = []
  if (mode === "along_180" && doorPane) {
    extraLabels.push({ at: z0((doorPane.a.x + doorPane.b.x) / 2, 0, bz), text: "штанга", dy: 6.4 })
  }

  return {
    depthSign,
    height: h,
    panes,
    walls,
    profile: null,
    joint,
    hinges,
    handle,
    grips: handle && handle.type !== "knob" ? [{ a: handle.gripA, b: handle.gripB }] : [],
    swingArrow,
    slideArrows: [],
    bars,
    fittings,
    cornerJoint,
    track: null,
    trackNear: null,
    returnTrack: null,
    returnTrackNear: null,
    rollers: [],
    uProfile: null,
    returnUProfile: null,
    altBottom: [],
    seals: [],
    dims,
    extraLabels,
    mark449: null,
  }
}

function frontPane(panel: Panel, x0: number, x1: number, h: number): Pane {
  return {
    kind: panel.kind,
    role: "front",
    a: z0(x0, 0, 0),
    b: z0(x1, 0, 0),
    width: panel.width,
    label: `${panel.kind === "door" ? "дверь" : "глухая"} ${panel.width}`,
    labelAt: z0((x0 + x1) / 2, 0, h * 0.33),
  }
}

function swingHandle(sketch: Sketch, door: Pane, hingeEdge: Side, h: number): Model["handle"] {
  const spec = sketch.handle
  const type = spec?.type ?? "horizontal"
  const meetX = hingeEdge === "left" ? door.b.x : door.a.x
  const into = hingeEdge === "left" ? -1 : 1
  const edge = spec?.edge_offset ?? handleLimits.edgeOffset
  const zc = typeof spec?.center_height === "number" ? spec.center_height : handleLimits.centerHeight
  if (type === "knob") return { type: "knob", at: [z0(meetX + into * Math.max(edge, 80), 0, h / 2)] }
  const length = spec?.length ?? handleLimits.defaultLength
  if (type === "vertical") {
    const x = meetX + into * edge
    return {
      type: "vertical",
      length,
      a: z0(x, 0, zc - length / 2),
      b: z0(x, 0, zc + length / 2),
      gripA: z0(x, style.handleDepthMm, zc - length / 2),
      gripB: z0(x, style.handleDepthMm, zc + length / 2),
    }
  }
  const xOuter = meetX + into * edge
  const xInner = xOuter + into * length
  const y = style.handleDepthMm
  return {
    type: "horizontal",
    length,
    a: z0(Math.min(xOuter, xInner), 0, zc),
    b: z0(Math.max(xOuter, xInner), 0, zc),
    gripA: z0(Math.min(xOuter, xInner), y, zc),
    gripB: z0(Math.max(xOuter, xInner), y, zc),
  }
}

function paneMid(pane: Pane): V3 {
  return { x: (pane.a.x + pane.b.x) / 2, y: (pane.a.y + pane.b.y) / 2, z: 0 }
}

function resolveWalk(sketch: Sketch): Model {
  const h = sketch.height
  const w = sketch.front.panels[0]?.width ?? 0
  const wallLeft = sketch.front.wall_left !== false
  const d = sketch.bar?.wall_distance ?? w
  const mode = sketch.bar?.mode ?? "wall_90"
  const depthSign: -1 | 1 = wallLeft ? -1 : 1
  const pane: Pane = {
    kind: "fixed",
    role: "front",
    a: z0(0, 0, 0),
    b: z0(w, 0, 0),
    width: w,
    label: `глухая ${w}`,
    labelAt: z0(w / 2, 0, h * 0.45),
  }
  const freeX = wallLeft ? w : 0
  const c = z0(freeX, 0, h)
  const bars: Seg[] = []
  const fittings: Model["fittings"] = []
  const walls: V3[][] = []
  const band = style.wallBandMm
  const over = style.wallOverMm
  const wallX = wallLeft ? 0 : w
  const wallDir = wallLeft ? -1 : 1
  walls.push([
    z0(wallX, 0, -over),
    z0(wallX + wallDir * band, 0, -over),
    z0(wallX + wallDir * band, 0, h + over),
    z0(wallX, 0, h + over),
  ])
  if (mode === "wall_90") {
    const m = z0(freeX, d, h)
    bars.push({ a: c, b: m })
    fittings.push({ at: c, size: style.connectorPaper, label: "коннектор", labelAt: "below" })
    fittings.push({ at: m, size: style.wallFittingPaper })
    walls.push([
      z0(freeX - 40, d, h - 80),
      z0(freeX + 40, d, h - 80),
      z0(freeX + 40, d, h + 40),
      z0(freeX - 40, d, h + 40),
    ])
  } else if (mode === "wall_45") {
    const m = z0(wallLeft ? 0 : w, d, h)
    bars.push({ a: c, b: m })
    fittings.push({ at: c, size: style.connectorPaper, label: "коннектор", labelAt: "below" })
    fittings.push({ at: m, size: style.wallFittingPaper + 0.4, label: "шарнир", labelAt: "side" })
  }
  const profile: Seg = { a: z0(wallX, 0, 0), b: z0(wallX, 0, h) }
  const dims: Model["dims"] = [
    { a: z0(0, 0, 0), b: z0(w, 0, 0), text: String(w), offset: -14 },
    { a: z0(wallLeft ? w : 0, 0, 0), b: z0(wallLeft ? w : 0, 0, h), text: String(h), offset: wallLeft ? -14 : 14 },
  ]
  if (mode === "wall_90" || mode === "wall_45") {
    dims.push({ a: bars[0].a, b: bars[0].b, text: String(Math.round(dist(bars[0].a, bars[0].b))), offset: 8 })
  }
  return emptyRest({
    depthSign,
    height: h,
    panes: [pane],
    walls,
    profile,
    bars,
    fittings,
    dims,
    extraLabels: mode === "none" ? [] : [{ at: mid(bars[0].a, bars[0].b), text: "штанга", dy: 5 }],
  })
}

function resolveSlide(sketch: Sketch): Model {
  const h = sketch.height
  const overlap = sketch.slide?.overlap_mm ?? slideCfg.overlap_mm
  const opening = sketch.slide?.opening ?? 0
  const fixedSide = sketch.slide?.fixed_side ?? "left"
  const fixeds = sketch.front.panels.filter((p) => p.kind === "fixed")
  const panes: Pane[] = []
  const overall = fixeds.reduce((s, p) => s + p.width, 0) + opening

  const pushFixed = (x0: number, width: number) => {
    panes.push({
      kind: "fixed",
      role: "front",
      a: z0(x0, 0, 0),
      b: z0(x0 + width, 0, 0),
      width,
      label: `глухая ${width}`,
      labelAt: z0(x0 + width / 2, 0, h * 0.3),
    })
  }
  const pushSliding = (x0: number, glass: number, planeY = slideCfg.trackDepthMm) => {
    panes.push({
      kind: "sliding",
      role: "front",
      a: z0(x0, planeY, 0),
      b: z0(x0 + glass, planeY, 0),
      width: glass,
      label: `раздвижная ${glass}`,
      labelAt: z0(x0 + glass / 2, planeY, h * 0.3),
    })
  }

  const fw = fixeds[0]?.width ?? 0
  const glass = opening + overlap
  if (fixedSide === "left") {
    pushFixed(0, fw)
    pushSliding(fw - overlap, glass)
  } else {
    pushSliding(0, glass)
    pushFixed(opening, fw)
  }

  const span = overall
  const rail = railFrame(h)
  const shift = depthShift(rail.y)
  const track: Seg = { a: z0(shift, rail.y, rail.bottom), b: z0(span + shift, rail.y, rail.bottom) }
  const trackNear: Seg = { a: z0(shift, rail.y, rail.top), b: z0(span + shift, rail.y, rail.top) }
  const rollers = panes
    .filter((p) => p.kind === "sliding")
    .map((p) => z0((p.a.x + p.b.x) / 2 + shift, rail.y, rail.bottom))
  const uOn = sketch.slide?.bottom_u_profile !== false
  const uProfile = uOn ? { a: z0(0, 0, -22), b: z0(span, 0, -22) } : null
  const altBottom: Model["altBottom"] = []
  if (!uOn) {
    for (const p of panes.filter((p) => p.kind === "fixed")) {
      altBottom.push({ kind: "101-A", seg: { a: z0(p.a.x, 0, -8), b: z0(p.b.x, 0, -8) } })
    }
    const sliding = panes.filter((p) => p.kind === "sliding")
    if (sliding.length) {
      const x0 = Math.min(...sliding.map((p) => p.a.x))
      const x1 = Math.max(...sliding.map((p) => p.b.x))
      altBottom.push({ kind: "101-2", seg: { a: z0(x0, 0, -8), b: z0(x1, 0, -8) } })
    }
  }
  const seals: Seg[] = []
  const arrows: Seg[] = []
  const sliding = panes.filter((p) => p.kind === "sliding")
  for (const p of sliding) {
    const midX = (p.a.x + p.b.x) / 2
    const len = Math.min(180, p.width * 0.35)
    const sign = fixedSide === "left" ? -1 : 1
    arrows.push({
      a: z0(midX - sign * len / 2, p.a.y, h * 0.68),
      b: z0(midX + sign * len / 2, p.a.y, h * 0.68),
    })
  }
  const fixedPane = panes.find((pane) => pane.kind === "fixed")
  const hardware = slideDoorHardware(sketch, sliding, () => fixedPane)

  const dims: Model["dims"] = [{ a: z0(0, 0, 0), b: z0(span, 0, 0), text: String(span), offset: -18 }]
  dims.push({ a: z0(span, 0, 0), b: z0(span, 0, h), text: String(h), offset: -14 })

  const walls: V3[][] = []
  if (sketch.front.wall_left !== false) {
    walls.push([z0(0, 0, 0), z0(-style.wallBandMm, 0, 0), z0(-style.wallBandMm, 0, h), z0(0, 0, h)])
  }
  if (sketch.front.wall_right !== false) {
    walls.push([z0(span, 0, 0), z0(span + style.wallBandMm, 0, 0), z0(span + style.wallBandMm, 0, h), z0(span, 0, h)])
  }
  return emptyRest({
    depthSign: -1,
    height: h,
    panes,
    walls,
    bars: [],
    fittings: [],
    dims,
    track,
    trackNear,
    rollers,
    uProfile,
    altBottom,
    seals,
    slideArrows: arrows,
    handle: hardware.handle,
    grips: hardware.grips,
    extraLabels: [
      { at: z0(span * 0.16 + shift, 0, h + 46), text: "трек" },
      ...(uOn ? [{ at: z0(span * 0.84, 0, -22), text: "П-профиль", dy: -9 }] : []),
    ],
    mark449: null,
  })
}

/** Глухое и дверь на одной стороне угловой раздвижной. */
export function cornerSideGlass(width: number): { fixed: number; door: number } {
  const fixed = width / cornerSlide.fixedDivisor
  return { fixed, door: fixed + cornerSlide.overlap_mm }
}

function resolveCorner(sketch: Sketch): Model {
  const h = sketch.height
  const frontW = sketch.front.panels[0]?.width ?? 0
  const sideW = sketch.return?.panels[0]?.width ?? 0
  const frontGlass = cornerSideGlass(frontW)
  const sideGlass = cornerSideGlass(sideW)
  const doorForward = slideCfg.trackDepthMm
  const panes: Pane[] = []
  panes.push({
    kind: "fixed",
    role: "front",
    a: z0(frontW - frontGlass.fixed, 0, 0),
    b: z0(frontW, 0, 0),
    width: frontGlass.fixed,
    label: `глухая ${trimNum(frontGlass.fixed)}`,
    labelAt: z0(frontW - frontGlass.fixed / 2, 0, h * 0.3),
  })
  panes.push({
    kind: "sliding",
    role: "front",
    a: z0(0, doorForward, 0),
    b: z0(frontGlass.door, doorForward, 0),
    width: frontGlass.door,
    label: `раздвижная ${trimNum(frontGlass.door)}`,
    labelAt: z0(frontGlass.door * 0.55, doorForward, h * 0.3),
  })
  panes.push({
    kind: "fixed",
    role: "return",
    a: z0(0, sideW - sideGlass.fixed, 0),
    b: z0(0, sideW, 0),
    width: sideGlass.fixed,
    label: `глухая ${trimNum(sideGlass.fixed)}`,
    labelAt: z0(0, sideW - sideGlass.fixed * 0.45, h * 0.32),
  })
  panes.push({
    kind: "sliding",
    role: "return",
    a: z0(doorForward, 0, 0),
    b: z0(doorForward, sideGlass.door, 0),
    width: sideGlass.door,
    label: `раздвижная ${trimNum(sideGlass.door)}`,
    labelAt: z0(doorForward, sideGlass.door * 0.45, h * 0.32),
  })

  const rail = railFrame(h)
  const track: Seg = { a: z0(rail.y, rail.y, rail.bottom), b: z0(frontW, rail.y, rail.bottom) }
  const trackNear: Seg = { a: z0(rail.y, rail.y, rail.top), b: z0(frontW, rail.y, rail.top) }
  const returnTrack: Seg = { a: z0(rail.y, rail.y, rail.bottom), b: z0(rail.y, sideW, rail.bottom) }
  const returnTrackNear: Seg = { a: z0(rail.y, rail.y, rail.top), b: z0(rail.y, sideW, rail.top) }
  const rollers = [
    z0(frontGlass.door / 2, rail.y, rail.bottom),
    z0(rail.y, sideGlass.door / 2, rail.bottom),
  ]
  const uOn = sketch.corner?.bottom_u_profile !== false
  const uProfile = uOn ? { a: z0(0, 0, -22), b: z0(frontW, 0, -22) } : null
  const returnUProfile = uOn ? { a: z0(0, 0, -22), b: z0(0, sideW, -22) } : null

  const arrows: Seg[] = [
    {
      a: z0(frontGlass.door * 0.35, doorForward, h * 0.68),
      b: z0(frontGlass.door * 0.35 + Math.min(180, frontGlass.door * 0.35), doorForward, h * 0.68),
    },
    {
      a: z0(doorForward, sideGlass.door * 0.35, h * 0.68),
      b: z0(doorForward, sideGlass.door * 0.35 + Math.min(180, sideGlass.door * 0.35), h * 0.68),
    },
  ]

  const doors = panes.filter((pane) => pane.kind === "sliding")
  const hardware = slideDoorHardware(sketch, doors, (door) => panes.find((pane) => pane.kind === "fixed" && pane.role === door.role))

  const walls: V3[][] = []
  const band = style.wallBandMm
  const over = style.wallOverMm
  walls.push([
    z0(frontW, 0, -over),
    z0(frontW + band, 0, -over),
    z0(frontW + band, 0, h + over),
    z0(frontW, 0, h + over),
  ])
  walls.push([
    z0(0, sideW, -over),
    z0(-band, sideW, -over),
    z0(-band, sideW, h + over),
    z0(0, sideW, h + over),
  ])

  const dims: Model["dims"] = [
    { a: z0(0, 0, 0), b: z0(frontW, 0, 0), text: String(frontW), offset: -18 },
    { a: z0(frontW, 0, 0), b: z0(frontW, 0, h), text: String(h), offset: -14 },
    { a: z0(0, 0, 0), b: z0(0, sideW, 0), text: String(sideW), offset: 16, along: 0.72 },
  ]

  return emptyRest({
    depthSign: -1,
    height: h,
    panes,
    walls,
    joint: { a: z0(0, 0, 0), b: z0(0, 0, h) },
    dims,
    track,
    trackNear,
    returnTrack,
    returnTrackNear,
    rollers,
    uProfile,
    returnUProfile,
    slideArrows: arrows,
    handle: hardware.handle,
    grips: hardware.grips,
    extraLabels: [
      { at: z0(frontW * 0.34, 0, h + 52), text: "трек" },
      ...(uOn ? [{ at: z0(frontW * 0.82, 0, -22), text: "П-профиль", dy: -9 }] : []),
    ],
  })
}

/** Центр ручки у ведущего края: противоположного нахлёсту на глухое. */
function slideDoorHardware(
  sketch: Sketch,
  doors: Pane[],
  fixedFor: (door: Pane) => Pane | undefined,
): { handle: Model["handle"]; grips: Seg[] } {
  const edge = sketch.handle?.edge_offset ?? slideHandle.edgeOffsetMm
  const rawZ = sketch.handle?.center_height
  const z = typeof rawZ === "number" ? rawZ : slideHandle.heightMm
  const type = sketch.handle?.type ?? "knob"
  if (!doors.length) return { handle: null, grips: [] }
  if (type === "knob") {
    return { handle: { type: "knob", at: doors.map((door) => slideAnchor(door, fixedFor(door), edge, z)) }, grips: [] }
  }
  const length = sketch.handle?.length ?? handleLimits.defaultLength
  const grips = doors.map((door) => slideBar(door, fixedFor(door), edge, z, length, type))
  const grip = grips[0]
  return {
    handle: { type, length, a: grip.a, b: grip.b, gripA: grip.a, gripB: grip.b },
    grips,
  }
}

function slideAnchor(door: Pane, fixed: Pane | undefined, edge: number, z: number): V3 {
  if (door.role === "return") {
    const fixedMid = fixed ? (fixed.a.y + fixed.b.y) / 2 : (door.a.y + door.b.y) / 2
    const lead = Math.abs(door.a.y - fixedMid) > Math.abs(door.b.y - fixedMid) ? door.a.y : door.b.y
    const into = lead === door.a.y ? 1 : -1
    return z0(door.a.x, lead + into * edge, z)
  }
  const fixedMid = fixed ? (fixed.a.x + fixed.b.x) / 2 : (door.a.x + door.b.x) / 2
  const lead = Math.abs(door.a.x - fixedMid) > Math.abs(door.b.x - fixedMid) ? door.a.x : door.b.x
  const into = lead === door.a.x ? 1 : -1
  return z0(lead + into * edge, door.a.y, z)
}

function slideBar(door: Pane, fixed: Pane | undefined, edge: number, z: number, length: number, type: "horizontal" | "vertical"): Seg {
  const center = slideAnchor(door, fixed, edge, z)
  if (type === "vertical") {
    return { a: z0(center.x, center.y, z - length / 2), b: z0(center.x, center.y, z + length / 2) }
  }
  if (door.role === "return") {
    const dir = Math.abs(center.y - door.a.y) < Math.abs(center.y - door.b.y) ? 1 : -1
    return { a: z0(center.x, center.y, z), b: z0(center.x, center.y + dir * length, z) }
  }
  const dir = Math.abs(center.x - door.a.x) < Math.abs(center.x - door.b.x) ? 1 : -1
  return { a: z0(center.x, center.y, z), b: z0(center.x + dir * length, center.y, z) }
}

function railFrame(h: number): { y: number; bottom: number; top: number } {
  return {
    y: slideCfg.trackDepthMm,
    bottom: h - slideCfg.trackBelowTopMm,
    top: h - slideCfg.trackTopBelowMm,
  }
}

function depthShift(y: number): number {
  const rad = (projection.angleDeg * Math.PI) / 180
  return projection.k * y * Math.cos(rad)
}

function trimNum(value: number): string {
  return String(Math.round(value * 10) / 10).replace(/\.0$/, "")
}

function emptyRest(partial: Partial<Model> & Pick<Model, "depthSign" | "height" | "panes">): Model {
  return {
    walls: [],
    profile: null,
    joint: null,
    hinges: [],
    handle: null,
    swingArrow: null,
    grips: [],
    slideArrows: [],
    bars: [],
    fittings: [],
    cornerJoint: null,
    track: null,
    trackNear: null,
    returnTrack: null,
    returnTrackNear: null,
    rollers: [],
    uProfile: null,
    returnUProfile: null,
    altBottom: [],
    seals: [],
    dims: [],
    extraLabels: [],
    mark449: null,
    ...partial,
  }
}

function dist(a: V3, b: V3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

function mid(a: V3, b: V3): V3 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
}

/** Стекло створки раздвижной, как в §2.5. Для подсказки мастера. */
export function slidingGlassWidth(sketch: Sketch): number | null {
  if (sketch.layout !== "slide_line" || !sketch.slide) return null
  const overlap = sketch.slide.overlap_mm ?? slideCfg.overlap_mm
  return sketch.slide.opening + overlap
}

export function slidingOverall(sketch: Sketch): number | null {
  if (sketch.layout !== "slide_line" || !sketch.slide) return null
  const fixed = sketch.front.panels.filter((p) => p.kind === "fixed").reduce((s, p) => s + p.width, 0)
  return fixed + sketch.slide.opening
}
