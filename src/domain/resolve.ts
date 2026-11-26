import { handleLimits, hinges as hingeCfg, slide as slideCfg, style } from "@/config"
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
  track: Seg | null
  rollers: V3[]
  uProfile: Seg | null
  altBottom: { kind: "101-A" | "101-2"; seg: Seg }[]
  seals: Seg[]
  dims: { a: V3; b: V3; text: string; offset: number }[]
  extraLabels: { at: V3; text: string; dy?: number }[]
  mark449: V3 | null
}

const z0 = (x: number, y: number, z: number): V3 => ({ x, y, z })

export function resolve(sketch: Sketch): Model {
  if (sketch.layout === "L") return resolveL(sketch)
  if (sketch.layout === "walkin") return resolveWalk(sketch)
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
    dims.push({ a: z0(cornerX, 0, 0), b: z0(cornerX, depth, 0), text: String(depth), offset: 15 })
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
    rollers: [],
    uProfile: null,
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
  const count = sketch.slide?.moving_count ?? 1
  const position = sketch.slide?.position ?? "side"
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
      labelAt: z0(x0 + width / 2, 0, h * 0.38),
    })
  }
  const pushSliding = (x0: number, glass: number) => {
    panes.push({
      kind: "sliding",
      role: "front",
      a: z0(x0, -12, 0),
      b: z0(x0 + glass, -12, 0),
      width: glass,
      label: `раздвижная ${glass}`,
      labelAt: z0(x0 + glass / 2, -12, h * 0.55),
    })
  }

  if (count === 1 && position === "side") {
    const fw = fixeds[0]?.width ?? 0
    const glass = opening + overlap
    if (fixedSide === "left") {
      pushFixed(0, fw)
      pushSliding(fw - overlap, glass)
    } else {
      pushSliding(0, glass)
      pushFixed(opening, fw)
    }
  } else if (count === 1 && position === "center") {
    const left = fixeds[0]?.width ?? 0
    const right = fixeds[1]?.width ?? 0
    const glass = opening + 2 * overlap
    pushFixed(0, left)
    pushSliding(left - overlap, glass)
    pushFixed(left + opening, right)
  } else {
    const shares = sharePair(sketch, opening)
    const leftW = fixeds.length >= 1 && (sketch.slide?.fixed_edges === "left" || sketch.slide?.fixed_edges === "both" || (fixeds.length === 1 && fixedSide === "left") || fixeds.length >= 2)
      ? fixeds[0].width
      : 0
    const rightW = sketch.slide?.fixed_edges === "both" || fixeds.length >= 2
      ? fixeds[fixeds.length - 1].width
      : sketch.slide?.fixed_edges === "right" || (fixeds.length === 1 && fixedSide === "right")
        ? fixeds[0].width
        : 0
    const useLeft = leftW > 0 && !(fixeds.length === 1 && fixedSide === "right" && sketch.slide?.fixed_edges !== "both")
    const fl = useLeft ? leftW : 0
    const fr = rightW
    if (fl) pushFixed(0, fl)
    const glassL = shares[0] + overlap
    const glassR = shares[1] + overlap
    pushSliding(fl ? fl - overlap : 0, fl ? glassL : glassL)
    const rightOrigin = fr ? fl + opening - shares[1] : opening - glassR
    pushSliding(rightOrigin, fr ? shares[1] + overlap : glassR)
    if (fr) pushFixed(fl + opening, fr)
  }

  const span = overall
  const trackY = 0
  const track: Seg = { a: z0(0, trackY, h + 36), b: z0(span, trackY, h + 36) }
  const rollers = panes
    .filter((p) => p.kind === "sliding")
    .map((p) => z0((p.a.x + p.b.x) / 2, trackY, h + 36))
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
  if (sketch.slide?.seals?.outer_212 !== false) {
    for (const p of panes.filter((p) => p.kind === "sliding")) {
      const outerX = p.a.x < span / 2 ? p.a.x : p.b.x
      seals.push({ a: z0(outerX, -12, h * 0.2), b: z0(outerX, -12, h * 0.8) })
    }
  }
  const arrows: Seg[] = []
  const sliding = panes.filter((p) => p.kind === "sliding")
  const dir = sketch.slide?.direction ?? "left"
  for (const p of sliding) {
    const midX = (p.a.x + p.b.x) / 2
    const len = Math.min(180, p.width * 0.35)
    let sign = dir === "right" ? 1 : -1
    if (dir === "inward" || count === 2) sign = midX < span / 2 ? 1 : -1
    if (count === 1 && position === "side") sign = fixedSide === "left" ? -1 : 1
    if (count === 1 && position === "center") sign = dir === "right" ? 1 : -1
    arrows.push({
      a: z0(midX - sign * len / 2, -12, h * 0.62),
      b: z0(midX + sign * len / 2, -12, h * 0.62),
    })
  }
  const knobZ = sketch.handle?.center_height === "mid" || sketch.handle?.center_height == null
    ? h / 2
    : sketch.handle.center_height
  const handleType = sketch.handle?.type ?? "knob"
  let handle: Model["handle"] = null
  let grips: Seg[] = []
  if (handleType === "knob") {
    handle = { type: "knob", at: sliding.map((p) => z0((p.a.x + p.b.x) / 2, -12, knobZ)) }
  } else if (sliding[0]) {
    const length = sketch.handle?.length ?? handleLimits.defaultLength
    grips = sliding.map((p) => {
      const cx = (p.a.x + p.b.x) / 2
      if (handleType === "vertical") {
        return { a: z0(cx, -12, knobZ - length / 2), b: z0(cx, -12, knobZ + length / 2) }
      }
      return { a: z0(cx - length / 2, -12, knobZ), b: z0(cx + length / 2, -12, knobZ) }
    })
    handle = {
      type: handleType,
      length,
      a: grips[0].a,
      b: grips[0].b,
      gripA: grips[0].a,
      gripB: grips[0].b,
    }
  }

  const dims: Model["dims"] = [{ a: z0(0, 0, 0), b: z0(span, 0, 0), text: String(span), offset: -18 }]
  dims.push({ a: z0(span, 0, 0), b: z0(span, 0, h), text: String(h), offset: -14 })

  const walls: V3[][] = []
  if (sketch.front.wall_left !== false) {
    walls.push([z0(0, 0, 0), z0(-style.wallBandMm, 0, 0), z0(-style.wallBandMm, 0, h), z0(0, 0, h)])
  }
  if (sketch.front.wall_right !== false) {
    walls.push([z0(span, 0, 0), z0(span + style.wallBandMm, 0, 0), z0(span + style.wallBandMm, 0, h), z0(span, 0, h)])
  }
  const mark449 = position === "center" && count === 1 ? z0(panes.find((p) => p.kind === "fixed")?.b.x ?? 0, 0, h + 36) : null

  const slideHandles = handleType === "knob" ? null : handle
  return emptyRest({
    depthSign: -1,
    height: h,
    panes,
    walls,
    bars: [],
    fittings: [],
    dims,
    track,
    rollers,
    uProfile,
    altBottom,
    seals,
    slideArrows: arrows,
    handle: slideHandles ?? handle,
    grips,
    extraLabels: [
      { at: z0(span / 2, 0, h + 36), text: "трек", dy: -5 },
      ...(uOn ? [{ at: z0(span * 0.72, 0, -22), text: "П-профиль", dy: -7 }] : []),
      ...(mark449 ? [{ at: mark449, text: "449", dy: 6 }] : []),
    ],
    mark449,
  })
}

function sharePair(sketch: Sketch, opening: number): [number, number] {
  const shares = sketch.slide?.shares
  if (Array.isArray(shares) && shares.length === 2) return [shares[0], shares[1]]
  const half = Math.round(opening / 2)
  return [half, opening - half]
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
    rollers: [],
    uProfile: null,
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
  const opening = sketch.slide.opening
  if (sketch.slide.moving_count === 2) {
    const [a] = sharePair(sketch, opening)
    return a + overlap
  }
  if (sketch.slide.position === "center") return opening + 2 * overlap
  return opening + overlap
}

export function slidingOverall(sketch: Sketch): number | null {
  if (sketch.layout !== "slide_line" || !sketch.slide) return null
  const fixed = sketch.front.panels.filter((p) => p.kind === "fixed").reduce((s, p) => s + p.width, 0)
  return fixed + sketch.slide.opening
}
