import { cornerHandle, cornerSlide, handleLimits, hinges as hingeCfg, projection, slide as slideCfg, slideHandle, style } from "@/config"
import { nichePartial, trapezoidPartial, uPartial } from "@/domain/resolve-forms"
import { autoHingeCount, hingeZs } from "@/domain/hinges"
import type { HandleSpec, Panel, Sketch, Side } from "@/domain/types"

export type V3 = { x: number; y: number; z: number }

export type Pane = {
  id: string
  kind: "door" | "fixed" | "sliding"
  role: "front" | "return" | "right"
  /** Углы лицевой грани: низ-лево, низ-право, верх-право, верх-лево в осях x/y. */
  a: V3
  b: V3
  width: number
  label: string
  labelAt: V3
}

export type Seg = { a: V3; b: V3; wing?: "right"; endWing?: "right"; profile?: "stabilizer" | "wall-edge" | "tube"; angle?: 90 | 45 }

/** Внутренняя грань стены по глубине: points 0 и 3 — ближний торец, 1 и 2 — дальний. */
export type WallFace = { points: V3[]; wing?: "right"; farWing?: "right" }

export const faceDepthMm = 310
export const faceDropMm = 160
export const seatAlongMm = 205
export const seatDropMm = 64

/** Светлый параллелограмм внутренней грани от верхней кромки стекла в глубину. */
export function innerFace(origin: { x: number; y: number }, dir: { x: number; y: number }, h: number, depth = faceDepthMm, drop = faceDropMm): V3[] {
  const len = Math.hypot(dir.x, dir.y) || 1
  const ux = dir.x / len
  const uy = dir.y / len
  const far = { x: origin.x + ux * depth, y: origin.y + uy * depth }
  return [
    { x: origin.x, y: origin.y, z: h },
    { x: far.x, y: far.y, z: h },
    { x: far.x, y: far.y, z: h - drop },
    { x: origin.x, y: origin.y, z: h - drop },
  ]
}

/** Вертикальная полоса задней стены между двумя углами. */
export function bandFace(a: { x: number; y: number }, b: { x: number; y: number }, h: number, drop = faceDropMm): V3[] {
  return [
    { x: a.x, y: a.y, z: h },
    { x: b.x, y: b.y, z: h },
    { x: b.x, y: b.y, z: h - drop },
    { x: a.x, y: a.y, z: h - drop },
  ]
}

/** Точка крепления внутри грани: по стене, ниже верхней кромки. */
export function seatOnFace(origin: { x: number; y: number }, dir: { x: number; y: number }, h: number, along = seatAlongMm): V3 {
  const len = Math.hypot(dir.x, dir.y) || 1
  const reach = Math.min(Math.max(80, along), faceDepthMm - 80)
  return {
    x: origin.x + (dir.x / len) * reach,
    y: origin.y + (dir.y / len) * reach,
    z: h - seatDropMm,
  }
}

export type Model = {
  /** −1: глубина влево-вверх, +1: вправо-вверх. */
  depthSign: -1 | 1
  height: number
  panes: Pane[]
  walls: V3[][]
  /** Стены правого крыла: проекция в противоположную сторону. */
  rightWalls?: V3[][]
  /** Внутренние грани стен по глубине, на них лежат пластины и фланцы. */
  wallFaces?: WallFace[]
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
  dims: { a: V3; b: V3; text: string; offset: number; along?: number; avoidHinges?: boolean; avoid?: V3[]; clearRadius?: number; knobAt?: V3; shelf?: boolean; beside?: "down"; wing?: "right" }[]
  fittings: { at: V3; size: number; label?: string; labelAt?: "below" | "side"; wing?: "right"; plate?: boolean; profile?: "stabilizer" | "flange" | "clamp" }[]
  extraLabels: { at: V3; text: string; dy?: number; lines?: string[]; paneId?: string; leader?: boolean; wing?: "right" }[]
  towel: Seg | null
  mark449: V3 | null
}

const z0 = (x: number, y: number, z: number): V3 => ({ x, y, z })

export function resolve(sketch: Sketch): Model {
  const model = resolveLayout(sketch)
  seatBarsOnEdge(model)
  return model
}

function resolveLayout(sketch: Sketch): Model {
  if (sketch.layout === "L") return resolveL(sketch)
  if (sketch.layout === "walkin") return resolveWalk(sketch)
  if (sketch.layout === "corner_slide") return resolveCorner(sketch)
  if (sketch.layout === "niche") return overlayHandles(sketch, emptyRest(nichePartial(sketch)))
  if (sketch.layout === "U") return overlayHandles(sketch, emptyRest(uPartial(sketch)))
  if (sketch.layout === "trapezoid") return overlayHandles(sketch, emptyRest(trapezoidPartial(sketch)))
  return resolveSlide(sketch)
}

function samePoint(p: V3, q: V3): boolean {
  return Math.abs(p.x - q.x) < 0.6 && Math.abs(p.y - q.y) < 0.6 && Math.abs(p.z - q.z) < 0.6
}

/** Трубка лежит на зажиме над верхней кромкой. Кружок на стекле заменяется зажимом. */
function seatBarsOnEdge(model: Model) {
  const z = model.height + style.tubeAboveMm
  for (const bar of model.bars) {
    if (bar.profile !== "tube") continue
    const oldA = { ...bar.a }
    const oldB = { ...bar.b }
    bar.a = { ...bar.a, z }
    bar.b = { ...bar.b, z }
    for (const fit of model.fittings) {
      if (fit.profile === "stabilizer") continue
      if (samePoint(fit.at, oldA)) {
        fit.profile = "clamp"
        fit.at = { x: oldA.x, y: oldA.y, z: model.height }
        fit.label = undefined
      } else if (samePoint(fit.at, oldB)) {
        fit.at = { ...fit.at, z }
      }
    }
    for (const dim of model.dims) {
      if (samePoint(dim.a, oldA)) dim.a = { ...bar.a }
      if (samePoint(dim.b, oldA)) dim.b = { ...bar.a }
      if (samePoint(dim.a, oldB)) dim.a = { ...bar.b }
      if (samePoint(dim.b, oldB)) dim.b = { ...bar.b }
    }
  }
  for (const fit of model.fittings) {
    if (fit.profile) continue
    if (Math.abs(fit.size - style.connectorPaper) > 0.05) continue
    fit.profile = "clamp"
    fit.label = undefined
  }
  if (model.fittings.some((fit) => fit.profile === "clamp") && !model.extraLabels.some((label) => label.text.includes("кромку"))) {
    const clamp = model.fittings.find((fit) => fit.profile === "clamp")
    if (clamp) {
      model.extraLabels.push({
        at: clamp.at,
        text: "коннектор на кромку стекла",
        lines: ["коннектор", "на кромку стекла"],
        leader: true,
        dy: -14,
      })
    }
  }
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
    panes.push(frontPane(panel, x0, x1, h, `front-${panes.length}`))
  }
  if (ret) {
    panes.push({
      id: "return-0",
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
  let listedGrips: Seg[] | null = null
  let swingArrow: Model["swingArrow"] = null

  if (door && doorPane) {
    const hingeEdge = door.swing?.hinge_edge ?? (side === "left" ? "left" : "right")
    const hingeX = hingeEdge === "left" ? doorPane.a.x : doorPane.b.x
    const meetX = hingeEdge === "left" ? doorPane.b.x : doorPane.a.x
    const offset = sketch.hinges?.offset_from_edges ?? hingeCfg.offsetFromEdgesMm
    const count = hingeCountFor(sketch, door.width)
    for (const z of hingeZs(h, count, offset)) hinges.push(z0(hingeX, 0, z))
    joint = { a: z0(meetX, 0, 0), b: z0(meetX, 0, h) }
    handle = swingHandle(sketch, doorPane, hingeEdge)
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
  } else if (mode === "stabilizer") {
    const frontWallX = side === "left" ? frontSum : 0
    const frontFixed = panes.find((pane) => pane.kind === "fixed" && pane.role === "front")
    const touches = frontFixed && (Math.abs(Math.min(frontFixed.a.x, frontFixed.b.x) - frontWallX) < 1 || Math.abs(Math.max(frontFixed.a.x, frontFixed.b.x) - frontWallX) < 1)
    if (frontFixed && touches) {
      const into = frontWallX === 0 ? 1 : -1
      const reach = Math.min(260, frontFixed.width - 8)
      const joint = z0(frontWallX, 0, h)
      const plate = seatOnFace({ x: frontWallX, y: 0 }, { x: 0, y: 1 }, h)
      bars.push({ a: z0(frontWallX + into * reach, 0, h), b: joint, profile: "stabilizer" })
      bars.push({ a: joint, b: plate, profile: "stabilizer" })
      fittings.push({ at: plate, size: style.wallFittingPaper, plate: true, profile: "stabilizer" })
    } else if (ret) {
      const into = side === "left" ? 1 : -1
      const reach = Math.min(260, depth - 8)
      const joint = z0(cornerX, depth, h)
      const plate = seatOnFace({ x: cornerX, y: depth }, { x: into, y: 0 }, h, Math.min(seatAlongMm, Math.max(120, frontSum - 40)))
      bars.push({ a: z0(cornerX, depth - reach, h), b: joint, profile: "stabilizer" })
      bars.push({ a: joint, b: plate, profile: "stabilizer" })
      fittings.push({ at: plate, size: style.wallFittingPaper, plate: true, profile: "stabilizer" })
    }
  } else if ((mode === "wall_90" || mode === "wall_45") && ret) {
    const frontWallX = side === "left" ? frontSum : 0
    const fixedFront = panes.find((pane) => pane.kind === "fixed" && pane.role === "front")
    const bar = fixedFront
      ? frontBrace(
          mode,
          Math.min(fixedFront.a.x, fixedFront.b.x),
          Math.max(fixedFront.a.x, fixedFront.b.x),
          frontWallX,
          h,
          depth,
          Math.abs(Math.min(fixedFront.a.x, fixedFront.b.x) - frontWallX) < 1 || Math.abs(Math.max(fixedFront.a.x, fixedFront.b.x) - frontWallX) < 1,
        )
      : braceOnReturn(mode, cornerX, side === "left" ? 1 : -1, depth, h, sketch.bar?.wall_distance)
    bars.push(bar)
    fittings.push({ at: bar.a, size: style.connectorPaper, label: "коннектор", labelAt: "below", profile: "flange" })
    fittings.push({ at: bar.b, size: style.wallFittingPaper, profile: "flange" })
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
  if (mode === "stabilizer" || mode === "wall_90" || mode === "wall_45") {
    for (const wall of walls) for (const point of wall) if (point.z > h) point.z = h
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
  if (!sketch.handles && handle && handle.type !== "knob") {
    dims.push({ a: handle.a, b: handle.b, text: String(handle.length), offset: 14, along: 0.2 })
  }

  const extraLabels: Model["extraLabels"] = []
  const barName = mode === "along_180" ? "труба" : mode === "wall_90" ? "штанга 90°" : mode === "wall_45" ? "штанга 45°" : mode === "stabilizer" ? "стабилизатор" : ""
  if (barName && bars[0]) {
    if (mode === "along_180") {
      const at = doorPane ? z0((doorPane.a.x + doorPane.b.x) / 2, 0, bz) : mid(bars[0].a, bars[0].b)
      extraLabels.push({ at, text: barName, dy: 6.4 })
    } else {
      const arm = bars.find((bar) => bar.profile === "stabilizer" && Math.abs(bar.a.y - bar.b.y) > 20)
      const tube = bars.find((bar) => bar.profile === "tube")
      const shown = arm ?? tube ?? bars[0]
      extraLabels.push({ at: shown.b, text: barName, dy: 16, leader: true, wing: shown.wing })
    }
  }
  if (sketch.handles) {
    const placed = applyHandleList(sketch, panes, dims, extraLabels)
    handle = placed.handle
    listedGrips = placed.grips
  } else if (handle && doorPane && door) {
    const hingeEdge = door.swing?.hinge_edge ?? (side === "left" ? "left" : "right")
    const meetX = hingeEdge === "left" ? doorPane.b.x : doorPane.a.x
    const center = handle.type === "knob" ? handle.at[0] : mid(handle.a, handle.b)
    pushHardwareDims(dims, { ...center, y: 0 }, meetX, "x")
    const name = sketch.handle?.model?.trim()
    if (name) extraLabels.push({ at: z0(center.x - 36, 0, Math.max(center.z - 90, 120)), text: name })
  }

  const wallFaces: WallFace[] = []
  if (mode === "stabilizer") {
    const frontWallX = side === "left" ? frontSum : 0
    const lands = bars.filter((bar) => Math.abs(bar.b.x - frontWallX) < 1.5 && bar.b.y > 30)
    if (lands.length) {
      const reach = Math.max(faceDepthMm, ...lands.map((bar) => bar.b.y + 120))
      wallFaces.push({ points: innerFace({ x: frontWallX, y: 0 }, { x: 0, y: 1 }, h, Math.min(depth - 20, reach)) })
    }
  }
  if (mode === "wall_90" && ret) {
    wallFaces.push({ points: bandFace({ x: cornerX, y: depth }, { x: side === "left" ? frontSum : 0, y: depth }, h) })
  }

  return {
    depthSign,
    height: h,
    panes,
    walls,
    wallFaces,
    profile: null,
    joint,
    hinges,
    handle,
    grips: listedGrips ?? (handle && handle.type !== "knob" ? [{ a: handle.gripA, b: handle.gripB }] : []),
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
    towel: null,
    mark449: null,
  }
}

function frontPane(panel: Panel, x0: number, x1: number, h: number, id: string): Pane {
  return {
    id,
    kind: panel.kind,
    role: "front",
    a: z0(x0, 0, 0),
    b: z0(x1, 0, 0),
    width: panel.width,
    label: `${panel.kind === "door" ? "дверь" : "глухая"} ${panel.width}`,
    labelAt: z0((x0 + x1) / 2, 0, h * 0.33),
  }
}

/** Отступ центра ручки от края. У распашной горизонтальной планки без ручного ввода — половина длины плюс 40. */
export function swingBarOffset(spec: Sketch["handle"] | undefined, sliding: boolean): number {
  const length = spec?.length ?? handleLimits.defaultLength
  const type = spec?.type ?? (sliding ? "knob" : "horizontal")
  if (!sliding && type === "horizontal" && !spec?.edge_manual) return length / 2 + handleLimits.edgeOffset
  if (typeof spec?.edge_offset === "number") return spec.edge_offset
  return sliding ? slideHandle.edgeOffsetMm : handleLimits.edgeOffset
}

function swingHandle(sketch: Sketch, door: Pane, hingeEdge: Side): Model["handle"] {
  const spec = sketch.handle
  const type = spec?.type ?? "horizontal"
  const meetX = hingeEdge === "left" ? door.b.x : door.a.x
  const into = hingeEdge === "left" ? -1 : 1
  const edge = swingBarOffset(spec, false)
  const zc = typeof spec?.center_height === "number" ? spec.center_height : handleLimits.centerHeight
  const centerX = clampAlong(meetX + into * edge, door.a.x, door.b.x, type === "knob" ? 0 : (spec?.length ?? handleLimits.defaultLength) / 2)
  if (type === "knob") return { type: "knob", at: [z0(centerX, 0, zc)] }
  const length = spec?.length ?? handleLimits.defaultLength
  if (type === "vertical") {
    const a = z0(centerX, 0, zc - length / 2)
    const b = z0(centerX, 0, zc + length / 2)
    return { type, length, a, b, gripA: { ...a, y: style.handleDepthMm }, gripB: { ...b, y: style.handleDepthMm } }
  }
  const a = z0(centerX - length / 2, 0, zc)
  const b = z0(centerX + length / 2, 0, zc)
  const y = style.handleDepthMm
  return { type: "horizontal", length, a, b, gripA: { ...a, y }, gripB: { ...b, y } }
}

function braceReach(asked: number | undefined, span: number): number {
  const wanted = asked && asked > 0 ? asked : 400
  return Math.max(80, Math.min(wanted, Math.max(80, span - 40)))
}

/** На верхней кромке глухого, примерно на 1/2 ширины от стены, не в углу. */
function glassFromWall(lo: number, hi: number, wallX: number): number {
  const span = Math.max(0, hi - lo)
  const end = Math.abs(hi - wallX) <= Math.abs(lo - wallX) ? hi : lo
  const into = end === hi ? -1 : 1
  const fromWall = Math.min(span * 0.5, Math.max(span * 0.42, Math.min(span - 16, span * 0.5)))
  return end + into * Math.max(span * 0.33, fromWall)
}

function frontBrace(mode: "wall_90" | "wall_45", lo: number, hi: number, wallX: number, h: number, roomDepth: number, touches: boolean): Seg {
  const span = Math.max(0, hi - lo)
  if (mode === "wall_90") {
    const x = touches ? glassFromWall(lo, hi, wallX) : (lo + hi) / 2
    const depth = Math.max(120, roomDepth)
    return { a: z0(x, 0, h), b: z0(x, depth, h - 18), profile: "tube", angle: 90 }
  }
  if (touches) {
    const x = glassFromWall(lo, hi, wallX)
    const run = Math.abs(x - wallX)
    return { a: z0(x, 0, h), b: z0(wallX, run, h - 18), profile: "tube", angle: 45 }
  }
  const near = Math.abs(hi - wallX) < Math.abs(lo - wallX) ? hi : lo
  const dir = Math.sign(wallX - near) || 1
  const start = near - dir * Math.min(span * 0.25, 50)
  const run = Math.abs(wallX - start)
  return { a: z0(start, 0, h), b: z0(wallX, run, h - seatDropMm), profile: "tube", angle: 45 }
}

function braceOnReturn(mode: "wall_90" | "wall_45", cornerX: number, intoRoom: 1 | -1, depth: number, h: number, asked: number | undefined): Seg {
  const reach = Math.min(braceReach(asked, depth), Math.max(160, depth * 0.42))
  if (mode === "wall_90") {
    const y = Math.min(depth * 0.55, Math.max(depth * 0.35, 200))
    return { a: z0(cornerX, y, h), b: z0(cornerX + intoRoom * Math.min(reach, depth * 0.5), y, h - seatDropMm), profile: "tube", angle: 90 }
  }
  const run = Math.min(reach, depth - 80)
  return { a: z0(cornerX, depth - run, h), b: z0(cornerX + intoRoom * run, depth, h - seatDropMm), profile: "tube", angle: 45 }
}

function clampAlong(value: number, start: number, end: number, half: number): number {
  const lo = Math.min(start, end)
  const hi = Math.max(start, end)
  if (hi - lo < half * 2 + 24) return value
  const innerLo = lo + half + 12
  const innerHi = hi - half - 12
  return Math.min(innerHi, Math.max(innerLo, value))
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
    id: "fixed",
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
  if (mode === "wall_90" || mode === "wall_45" || mode === "stabilizer") {
    for (const point of walls[0] ?? []) if (point.z > h) point.z = h
  }
  if (mode === "wall_90") {
    const m = z0(freeX, d, h)
    bars.push({ a: c, b: m, profile: "tube", angle: 90 })
    fittings.push({ at: c, size: style.connectorPaper, label: "коннектор", labelAt: "below", profile: "flange" })
    fittings.push({ at: m, size: style.wallFittingPaper, profile: "flange" })
  } else if (mode === "stabilizer") {
    const into = wallX === 0 ? 1 : -1
    const reach = Math.min(260, w - 8)
    const joint = z0(wallX, 0, h)
    const plate = seatOnFace({ x: wallX, y: 0 }, { x: 0, y: 1 }, h)
    bars.push({ a: z0(wallX + into * reach, 0, h), b: joint, profile: "stabilizer" })
    bars.push({ a: joint, b: plate, profile: "stabilizer" })
    fittings.push({ at: plate, size: style.wallFittingPaper, plate: true, profile: "stabilizer" })
  } else if (mode === "along_180") {
    const depth = sketch.bar?.wall_distance ?? w
    const bz = h + (sketch.bar?.lift_drawing_mm ?? style.barLiftMm)
    bars.push({ a: z0(wallX, 0, bz), b: z0(freeX, 0, bz) })
    bars.push({ a: z0(freeX, 0, bz), b: z0(freeX, depth, bz) })
    fittings.push({ at: z0(wallX, 0, bz), size: style.wallFittingPaper, plate: true })
    fittings.push({ at: z0(freeX, depth, bz), size: style.wallFittingPaper, plate: true })
    fittings.push({ at: z0((wallX + freeX) / 2, 0, bz), size: style.connectorPaper })
  } else if (mode === "wall_45") {
    const m = z0(wallLeft ? 0 : w, d, h)
    bars.push({ a: c, b: m, profile: "tube", angle: 45 })
    fittings.push({ at: c, size: style.connectorPaper, label: "коннектор", labelAt: "below", profile: "flange" })
    fittings.push({ at: m, size: style.wallFittingPaper + 0.4, label: "шарнир", labelAt: "side", profile: "flange" })
  }
  const profile: Seg = { a: z0(wallX, 0, 0), b: z0(wallX, 0, h) }
  const dims: Model["dims"] = [
    { a: z0(0, 0, 0), b: z0(w, 0, 0), text: String(w), offset: -14 },
    { a: z0(wallLeft ? w : 0, 0, 0), b: z0(wallLeft ? w : 0, 0, h), text: String(h), offset: wallLeft ? -14 : 14 },
  ]
  if (mode === "wall_90" || mode === "wall_45") {
    dims.push({ a: bars[0].a, b: bars[0].b, text: String(Math.round(dist(bars[0].a, bars[0].b))), offset: 22 })
  }
  const wallFaces: WallFace[] = mode === "stabilizer"
    ? [{ points: innerFace({ x: wallX, y: 0 }, { x: 0, y: 1 }, h) }]
    : []
  return emptyRest({
    depthSign,
    height: h,
    panes: [pane],
    walls,
    wallFaces,
    profile,
    bars,
    fittings,
    dims,
    extraLabels: bars[0]
      ? [{
          at: mid((bars.find((bar) => bar.profile !== "wall-edge") ?? bars[0]).a, (bars.find((bar) => bar.profile !== "wall-edge") ?? bars[0]).b),
          text: mode === "stabilizer" ? "стабилизатор" : mode === "along_180" ? "труба" : "штанга",
          dy: 14,
          leader: mode === "stabilizer" || mode === "wall_45" || mode === "wall_90",
        }]
      : [],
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
      id: "fixed",
      kind: "fixed",
      role: "front",
      a: z0(x0, 0, 0),
      b: z0(x0 + width, 0, 0),
      width,
      label: `ширина стекла ${width}`,
      labelAt: z0(x0 + width * 0.78, 0, h * 0.42),
    })
  }
  const pushSliding = (x0: number, glass: number, planeY = slideCfg.trackDepthMm) => {
    panes.push({
      id: "door",
      kind: "sliding",
      role: "front",
      a: z0(x0, planeY, 0),
      b: z0(x0 + glass, planeY, 0),
      width: glass,
      label: `ширина двери ${glass}`,
      labelAt: z0(x0 + glass * (planeY >= 0 && x0 > 0 ? 0.32 : 0.68), planeY, h * 0.25),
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
  const hardware = sketch.handles ? { handle: null, grips: [] as Seg[] } : slideDoorHardware(sketch, sliding, () => fixedPane)

  const dims: Model["dims"] = [{ a: z0(0, 0, 0), b: z0(span, 0, 0), text: String(span), offset: -18 }]
  dims.push({ a: z0(span, 0, 0), b: z0(span, 0, h), text: String(h), offset: -14 })
  const towelLabels: Model["extraLabels"] = []
  let listed: { handle: Model["handle"]; grips: Seg[] } | null = null
  let towel: Seg | null = null
  if (sketch.handles) listed = applyHandleList(sketch, panes, dims, towelLabels)
  else {
    annotateHardware(dims, towelLabels, hardware, sliding, () => fixedPane, sketch)
    towel = null
  }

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
    handle: listed?.handle ?? hardware.handle,
    grips: listed?.grips ?? hardware.grips,
    towel,
    extraLabels: [
      { at: z0(span * 0.16 + shift, 0, h + 46), text: "трек" },
      ...(uOn ? [{ at: z0(span * 0.84, 0, -22), text: "П-профиль", dy: -9 }] : []),
      ...towelLabels,
    ],
    mark449: null,
  })
}

/** Глухое и дверь на одной стороне угловой раздвижной. */
export function cornerSideGlass(width: number): { fixed: number; door: number } {
  const fixed = width / cornerSlide.fixedDivisor
  return { fixed, door: fixed + cornerSlide.overlap_mm }
}

/** Стёкла угловой раздвижной. Одна дверь: на второй стороне только глухое во всю сторону. */
export function cornerGlasses(sketch: Sketch): {
  doors: 1 | 2
  doorSide: "front" | "return"
  frontFixed: number
  frontDoor: number | null
  frontSpan: number
  sideFixed: number
  sideDoor: number | null
  sideSpan: number
} {
  const overlap = cornerSlide.overlap_mm
  const frontPanel = sketch.front.panels[0]?.width ?? 0
  const sidePanel = sketch.return?.panels[0]?.width ?? 0
  const frontDerived = cornerSideGlass(frontPanel)
  const sideDerived = cornerSideGlass(sidePanel)
  const frontFixedStored = sketch.corner?.frontFixed
  const frontDoorStored = sketch.corner?.frontDoor
  const sideFixedStored = sketch.corner?.sideFixed
  const sideDoorStored = sketch.corner?.sideDoor
  const front = glassPair(frontFixedStored, frontDoorStored, frontDerived, frontPanel, overlap)
  const side = glassPair(sideFixedStored, sideDoorStored, sideDerived, sidePanel, overlap)
  const doors: 1 | 2 = sketch.corner?.doors === 1 ? 1 : 2
  const doorSide = sketch.corner?.doorSide === "return" ? "return" : "front"
  if (doors === 2) {
    return { doors, doorSide, frontFixed: front.fixed, frontDoor: front.door, frontSpan: front.span, sideFixed: side.fixed, sideDoor: side.door, sideSpan: side.span }
  }
  const closed = sideDoorStored == null ? (sideFixedStored ?? sidePanel) : side.span
  return { doors, doorSide, frontFixed: front.fixed, frontDoor: front.door, frontSpan: front.span, sideFixed: closed, sideDoor: null, sideSpan: closed }
}

function glassPair(storedFixed: number | undefined, storedDoor: number | undefined, derived: { fixed: number; door: number }, panel: number, overlap: number) {
  if (storedFixed == null && storedDoor == null) return { fixed: derived.fixed, door: derived.door, span: panel }
  const fixed = storedFixed ?? 400
  const door = storedDoor ?? 600
  return { fixed, door, span: fixed + door - overlap }
}

function resolveCorner(sketch: Sketch): Model {
  const h = sketch.height
  const glass = cornerGlasses(sketch)
  const frontW = glass.frontSpan
  const sideW = glass.sideSpan
  const doorForward = slideCfg.trackDepthMm
  const sideOnRight = glass.doors === 1 && glass.doorSide === "front"
  const panes: Pane[] = []
  if (glass.frontDoor == null) {
    panes.push({
      id: "front-fixed",
      kind: "fixed",
      role: "front",
      a: z0(0, 0, 0),
      b: z0(frontW, 0, 0),
      width: glass.frontFixed,
      label: `ширина стекла ${trimNum(glass.frontFixed)}`,
      labelAt: z0(frontW * 0.55, 0, h * 0.42),
    })
  } else {
    const fixed0 = sideOnRight ? 0 : frontW - glass.frontFixed
    const door0 = sideOnRight ? frontW - glass.frontDoor : 0
    const doorLabelX = sideOnRight
      ? (Math.max(door0, glass.frontFixed) + frontW) / 2
      : Math.min(glass.frontDoor * 0.42, Math.max(70, frontW - glass.frontFixed - 90))
    panes.push({
      id: "front-fixed",
      kind: "fixed",
      role: "front",
      a: z0(fixed0, 0, 0),
      b: z0(fixed0 + glass.frontFixed, 0, 0),
      width: glass.frontFixed,
      label: `ширина стекла ${trimNum(glass.frontFixed)}`,
      labelAt: z0(fixed0 + glass.frontFixed / 2, 0, h * 0.3),
    })
    panes.push({
      id: "front-door",
      kind: "sliding",
      role: "front",
      a: z0(door0, doorForward, 0),
      b: z0(door0 + glass.frontDoor, doorForward, 0),
      width: glass.frontDoor,
      label: `ширина двери ${trimNum(glass.frontDoor)}`,
      labelAt: z0(doorLabelX, doorForward, h * 0.66),
    })
  }
  if (glass.sideDoor == null) {
    const x = sideOnRight ? frontW : 0
    panes.push({
      id: "return-fixed",
      kind: "fixed",
      role: "return",
      a: z0(x, 0, 0),
      b: z0(x, sideW, 0),
      width: glass.sideFixed,
      label: `ширина стекла ${trimNum(glass.sideFixed)}`,
      labelAt: z0(x, sideW * 0.42, h * 0.55),
    })
  } else {
    panes.push({
      id: "return-fixed",
      kind: "fixed",
      role: "return",
      a: z0(0, sideW - glass.sideFixed, 0),
      b: z0(0, sideW, 0),
      width: glass.sideFixed,
      label: `ширина стекла ${trimNum(glass.sideFixed)}`,
      labelAt: z0(0, sideW - glass.sideFixed * 0.28, h * 0.55),
    })
    panes.push({
      id: "return-door",
      kind: "sliding",
      role: "return",
      a: z0(doorForward, 0, 0),
      b: z0(doorForward, glass.sideDoor, 0),
      width: glass.sideDoor,
      label: `ширина двери ${trimNum(glass.sideDoor)}`,
      labelAt: z0(doorForward, glass.sideDoor * 0.5, h * 0.64),
    })
  }

  const rail = railFrame(h)
  const track: Seg | null = glass.frontDoor == null ? null : sideOnRight
    ? { a: z0(0, rail.y, rail.bottom), b: z0(frontW - rail.y, rail.y, rail.bottom) }
    : { a: z0(rail.y, rail.y, rail.bottom), b: z0(frontW, rail.y, rail.bottom) }
  const trackNear: Seg | null = glass.frontDoor == null ? null : sideOnRight
    ? { a: z0(0, rail.y, rail.top), b: z0(frontW - rail.y, rail.y, rail.top) }
    : { a: z0(rail.y, rail.y, rail.top), b: z0(frontW, rail.y, rail.top) }
  const returnTrack: Seg | null = glass.sideDoor == null ? null : { a: z0(rail.y, rail.y, rail.bottom), b: z0(rail.y, sideW, rail.bottom) }
  const returnTrackNear: Seg | null = glass.sideDoor == null ? null : { a: z0(rail.y, rail.y, rail.top), b: z0(rail.y, sideW, rail.top) }
  const rollers = [
    ...(glass.frontDoor == null ? [] : [z0(sideOnRight ? frontW - glass.frontDoor / 2 : glass.frontDoor / 2, rail.y, rail.bottom)]),
    ...(glass.sideDoor == null ? [] : [z0(rail.y, glass.sideDoor / 2, rail.bottom)]),
  ]
  const uOn = sketch.corner?.bottom_u_profile !== false
  const uProfile = uOn && glass.frontDoor != null ? { a: z0(0, 0, -22), b: z0(frontW, 0, -22) } : null
  const returnUProfile = uOn && glass.sideDoor != null ? { a: z0(0, 0, -22), b: z0(0, sideW, -22) } : null

  const arrows: Seg[] = []
  if (glass.frontDoor != null) {
    const run = Math.min(180, glass.frontDoor * 0.35)
    const from = sideOnRight ? frontW - glass.frontDoor * 0.35 : glass.frontDoor * 0.35
    arrows.push({
      a: z0(from, doorForward, h * 0.68),
      b: z0(from + (sideOnRight ? -run : run), doorForward, h * 0.68),
    })
  }
  if (glass.sideDoor != null) {
    const sideRun = Math.min(160, glass.sideDoor * 0.34)
    const sideY0 = glass.sideDoor * 0.48
    const sideZ0 = h * 0.8
    const sideZ1 = sideZ0 - projection.k * Math.sin((projection.angleDeg * Math.PI) / 180) * sideRun
    arrows.push({
      a: z0(doorForward, sideY0, sideZ0),
      b: z0(doorForward, sideY0 + sideRun, sideZ1),
    })
  }

  const doors = panes.filter((pane) => pane.kind === "sliding")
  const fixedFor = (door: Pane) => panes.find((pane) => pane.kind === "fixed" && pane.role === door.role)
  const hardware = slideDoorHardware(sketch, doors, fixedFor)

  const walls: V3[][] = []
  const band = style.wallBandMm
  const over = style.wallOverMm
  walls.push(sideOnRight
    ? [z0(0, 0, -over), z0(-band, 0, -over), z0(-band, 0, h + over), z0(0, 0, h + over)]
    : [z0(frontW, 0, -over), z0(frontW + band, 0, -over), z0(frontW + band, 0, h + over), z0(frontW, 0, h + over)])
  walls.push(sideOnRight
    ? [z0(frontW, sideW, -over), z0(frontW + band, sideW, -over), z0(frontW + band, sideW, h + over), z0(frontW, sideW, h + over)]
    : [z0(0, sideW, -over), z0(-band, sideW, -over), z0(-band, sideW, h + over), z0(0, sideW, h + over)])

  const dims: Model["dims"] = [
    { a: z0(0, 0, 0), b: z0(frontW, 0, 0), text: String(frontW), offset: -34 },
    sideOnRight
      ? { a: z0(0, 0, 0), b: z0(0, 0, h), text: String(h), offset: 14 }
      : { a: z0(frontW, 0, 0), b: z0(frontW, 0, h), text: String(h), offset: -14 },
    sideOnRight
      ? { a: z0(frontW, 0, 0), b: z0(frontW, sideW, 0), text: String(sideW), offset: -16, along: 0.72 }
      : { a: z0(0, 0, 0), b: z0(0, sideW, 0), text: String(sideW), offset: 16, along: 0.72 },
  ]
  if (glass.frontDoor != null) {
    const door0 = sideOnRight ? frontW - glass.frontDoor : 0
    const fixed0 = sideOnRight ? 0 : frontW - glass.frontFixed
    dims.push({ a: z0(door0, 0, 0), b: z0(door0 + glass.frontDoor, 0, 0), text: trimNum(glass.frontDoor), offset: -18 })
    dims.push({ a: z0(fixed0, 0, 0), b: z0(fixed0 + glass.frontFixed, 0, 0), text: trimNum(glass.frontFixed), offset: -18 })
  }
  const towelLabels: Model["extraLabels"] = []
  let listed: { handle: Model["handle"]; grips: Seg[] } | null = null
  if (sketch.handles) listed = applyHandleList(sketch, panes, dims, towelLabels)
  else annotateHardware(dims, towelLabels, hardware, doors, fixedFor, sketch)
  const support = cornerSupport(sketch, h, frontW, sideW, glass.frontFixed)
  if (support.wall) walls.push(support.wall)
  const cornerMode = sketch.bar?.mode ?? "none"
  const wallFaces: WallFace[] = []
  if (cornerMode === "stabilizer" || cornerMode === "wall_45") {
    for (const wall of walls) for (const point of wall) if (point.z > h) point.z = h
    const land = support.bars.find((bar) => bar.profile === "tube" || bar.profile === "stabilizer")
    const reach = Math.max(faceDepthMm, (land?.b.y ?? seatAlongMm) + 120)
    wallFaces.push({ points: innerFace({ x: sideOnRight ? 0 : frontW, y: 0 }, { x: 0, y: 1 }, h, Math.min(sideW - 20, reach)) })
  }
  if (cornerMode === "wall_90") {
    for (const wall of walls) for (const point of wall) if (point.z > h) point.z = h
    wallFaces.push({ points: bandFace(sideOnRight ? { x: frontW, y: sideW } : { x: 0, y: sideW }, sideOnRight ? { x: 0, y: sideW } : { x: frontW, y: sideW }, h) })
  }

  return emptyRest({
    depthSign: sideOnRight ? 1 : -1,
    height: h,
    panes,
    walls,
    wallFaces,
    joint: sideOnRight ? { a: z0(frontW, 0, 0), b: z0(frontW, 0, h) } : { a: z0(0, 0, 0), b: z0(0, 0, h) },
    dims,
    track,
    trackNear,
    returnTrack,
    returnTrackNear,
    rollers,
    uProfile,
    returnUProfile,
    slideArrows: arrows,
    bars: support.bars,
    fittings: [
      ...support.fittings,
      ...(track && returnTrack ? [{ at: z0(rail.y, rail.y, rail.bottom), size: 3.1 }] : []),
    ],
    cornerJoint: support.cornerJoint,
    handle: listed?.handle ?? hardware.handle,
    grips: listed?.grips ?? hardware.grips,
    towel: null,
    extraLabels: [
      ...(track || returnTrack ? [{ at: track ? z0(frontW * 0.34, 0, h + 52) : z0(0, sideW * 0.34, h + 52), text: "трек" }] : []),
      ...(uProfile || returnUProfile ? [{ at: uProfile ? z0(frontW * 0.82, 0, -22) : z0(0, sideW * 0.72, -22), text: "П-профиль", dy: -9 }] : []),
      ...towelLabels,
      ...(support.label ? [support.label] : []),
    ],
  })
}

function cornerSupport(sketch: Sketch, h: number, frontW: number, sideW: number, fixedWidth: number): {
  bars: Seg[]
  fittings: Model["fittings"]
  cornerJoint: V3 | null
  wall: V3[] | null
  label: Model["extraLabels"][number] | null
} {
  const mode = sketch.bar?.mode ?? "none"
  const lift = sketch.bar?.lift_drawing_mm ?? style.barLiftMm
  const bz = h + lift
  if (mode === "along_180") {
    return {
      bars: [
        { a: z0(0, 0, bz), b: z0(frontW, 0, bz) },
        { a: z0(0, 0, bz), b: z0(0, sideW, bz) },
      ],
      fittings: [
        { at: z0(frontW, 0, bz), size: style.wallFittingPaper },
        { at: z0(0, sideW, bz), size: style.wallFittingPaper },
        { at: z0(frontW * 0.72, 0, bz), size: style.connectorPaper, label: "коннектор", labelAt: "below" },
        { at: z0(0, sideW * 0.72, bz), size: style.connectorPaper, label: "коннектор", labelAt: "side" },
      ],
      cornerJoint: z0(0, 0, bz),
      wall: null,
      label: { at: z0(frontW * 0.45, 0, bz), text: "труба", dy: 6.4 },
    }
  }
  if (mode === "wall_90" || mode === "wall_45") {
    const bar = frontBrace(mode, frontW - fixedWidth, frontW, frontW, h, sideW, true)
    return {
      bars: [bar],
      fittings: [
        { at: bar.a, size: style.connectorPaper, label: "коннектор", labelAt: "below", profile: "flange" },
        { at: bar.b, size: style.wallFittingPaper, profile: "flange" },
      ],
      cornerJoint: null,
      wall: null,
      label: { at: bar.b, text: mode === "wall_90" ? "штанга 90°" : "штанга 45°", dy: 16, leader: true },
    }
  }
  if (mode === "stabilizer") {
    const reach = Math.min(260, fixedWidth - 8)
    const joint = z0(frontW, 0, h)
    const plate = seatOnFace({ x: frontW, y: 0 }, { x: 0, y: 1 }, h)
    return {
      bars: [
        { a: z0(frontW - reach, 0, h), b: joint, profile: "stabilizer" },
        { a: joint, b: plate, profile: "stabilizer" },
      ],
      fittings: [{ at: plate, size: style.wallFittingPaper, plate: true, profile: "stabilizer" }],
      cornerJoint: null,
      wall: null,
      label: { at: plate, text: "стабилизатор", dy: 16, leader: true },
    }
  }
  return { bars: [], fittings: [], cornerJoint: null, wall: null, label: null }
}

function overlayHandles(sketch: Sketch, model: Model): Model {
  if (!sketch.handles) return model
  const extra = [...model.extraLabels]
  const placed = applyHandleList(sketch, model.panes, model.dims, extra)
  return { ...model, handle: placed.handle, grips: placed.grips, extraLabels: extra }
}

function applyHandleList(
  sketch: Sketch,
  panes: Pane[],
  dims: Model["dims"],
  labels: Model["extraLabels"],
): { handle: Model["handle"]; grips: Seg[] } {
  const knobs: V3[] = []
  const grips: Seg[] = []
  let bar: { type: "horizontal" | "vertical"; a: V3; b: V3; gripA: V3; gripB: V3; length: number } | null = null
  for (const spec of sketch.handles ?? []) {
    const pane = panes.find((item) => item.id === spec.target) ?? panes.find((item) => item.kind !== "fixed") ?? panes[0]
    if (!pane) continue
    const placed = placeSpec(sketch, spec, pane, panes)
    if (placed.knob) knobs.push(placed.knob)
    if (placed.grip) {
      grips.push(placed.grip)
      if (!bar) {
        const length = spec.length ?? handleLimits.defaultLength
        const vertical = Math.abs(placed.grip.a.z - placed.grip.b.z) > 1
        bar = { type: vertical ? "vertical" : "horizontal", length, a: placed.grip.a, b: placed.grip.b, gripA: placed.grip.a, gripB: placed.grip.b }
      }
    }
    const verticalBar = spec.type === "vertical"
    pushHardwareDims(dims, placed.center, placed.lead, placed.axis, {
      verticalLength: verticalBar ? (spec.length ?? handleLimits.defaultLength) : undefined,
      knob: spec.type === "knob",
      cornerCallout: sketch.layout === "corner_slide" && spec.type === "knob" ? (pane.role === "return" ? "above" : "below") : undefined,
    })
    const modelName = spec.model?.trim()
    if (modelName) {
      labels.push({
        at: captionAt(placed.center, pane, { axis: placed.axis, value: placed.lead, into: placed.into }),
        text: modelName,
        paneId: pane.id,
      })
    }
  }
  const handle: Model["handle"] = knobs.length && !bar
    ? { type: "knob", at: knobs }
    : bar ?? (knobs.length ? { type: "knob", at: knobs } : null)
  if (handle?.type === "knob" && bar) handle.at.push(...knobs)
  return { handle: handle?.type === "knob" || !knobs.length ? handle : { type: "knob", at: knobs }, grips }
}

function placeSpec(sketch: Sketch, spec: HandleSpec, pane: Pane, panes: Pane[]): {
  knob?: V3
  grip?: Seg
  center: V3
  lead: number
  into: 1 | -1
  axis: "x" | "y"
} {
  const axis: "x" | "y" = pane.role === "front" ? "x" : "y"
  const swing = pane.kind === "door"
  const orient = spec.type
  const length = spec.length ?? handleLimits.defaultLength
  const zc = typeof spec.center_height === "number"
    ? spec.center_height
    : (swing ? handleLimits.centerHeight : slideHandle.heightMm)
  const ref = swing ? swingLead(sketch, pane) : pane.kind === "sliding"
    ? leadOf(pane, panes.find((item) => item.kind === "fixed" && item.role === pane.role))
    : { axis, ...outerEdge(pane, panes), value: outerEdge(pane, panes).lead }
  const edge = swing && spec.type === "horizontal"
    ? swingBarOffset(spec, false)
    : (typeof spec.edge_offset === "number" ? spec.edge_offset : (pane.kind === "sliding" ? defaultSlideEdge(sketch) : handleLimits.edgeOffset))
  const spanA = axis === "x" ? pane.a.x : pane.a.y
  const spanB = axis === "x" ? pane.b.x : pane.b.y
  const alongValue = swing
    ? clampAlong(ref.value + ref.into * edge, spanA, spanB, orient === "horizontal" ? length / 2 : 0)
    : ref.value + ref.into * edge
  const center = axis === "x"
    ? z0(alongValue, pane.a.y, zc)
    : z0(pane.a.x, alongValue, zc)
  if (orient === "knob") return { knob: center, center, lead: ref.value, into: ref.into, axis }
  const half = length / 2
  const a = orient === "vertical"
    ? z0(center.x, center.y, zc - half)
    : axis === "x" ? z0(center.x - half, center.y, zc) : z0(center.x, center.y - half, zc)
  const b = orient === "vertical"
    ? z0(center.x, center.y, zc + half)
    : axis === "x" ? z0(center.x + half, center.y, zc) : z0(center.x, center.y + half, zc)
  const grip = swing ? { a: { ...a, y: style.handleDepthMm }, b: { ...b, y: style.handleDepthMm } } : { a, b }
  return { grip, center, lead: ref.value, into: ref.into, axis }
}

function swingLead(sketch: Sketch, pane: Pane): { axis: "x"; value: number; into: 1 | -1 } {
  const index = Number(pane.id.split("-")[1])
  const hinge = sketch.front.panels[index]?.swing?.hinge_edge ?? (sketch.return_side === "right" ? "right" : "left")
  return hinge === "left"
    ? { axis: "x", value: pane.b.x, into: -1 }
    : { axis: "x", value: pane.a.x, into: 1 }
}

/** Центр ручки у ведущего края: противоположного нахлёсту на глухое. */
function slideDoorHardware(
  sketch: Sketch,
  doors: Pane[],
  fixedFor: (door: Pane) => Pane | undefined,
): { handle: Model["handle"]; grips: Seg[] } {
  const edge = sketch.handle?.edge_offset ?? defaultSlideEdge(sketch)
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

function defaultSlideEdge(sketch: Sketch): number {
  return sketch.layout === "corner_slide" ? cornerHandle.edgeOffsetMm : slideHandle.edgeOffsetMm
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

function annotateHardware(
  dims: Model["dims"],
  labels: Model["extraLabels"],
  hardware: { handle: Model["handle"]; grips: Seg[] },
  doors: Pane[],
  fixedFor: (door: Pane) => Pane | undefined,
  sketch: Sketch,
) {
  const name = sketch.handle?.model?.trim()
  const pieces = hardware.handle?.type === "knob"
    ? hardware.handle.at.map((at) => ({ a: at, b: at }))
    : hardware.grips
  pieces.forEach((piece, index) => {
    const door = doors[index]
    if (!door) return
    const center = mid(piece.a, piece.b)
    const lead = leadOf(door, fixedFor(door))
    const vertical = Math.abs(piece.a.z - piece.b.z) > Math.abs((lead.axis === "x" ? piece.a.x : piece.a.y) - (lead.axis === "x" ? piece.b.x : piece.b.y)) + 1
    const reach = Math.abs(piece.a.z - piece.b.z)
    const knob = Math.hypot(piece.a.x - piece.b.x, piece.a.y - piece.b.y, piece.a.z - piece.b.z) < 0.5
    pushHardwareDims(dims, center, lead.value, lead.axis, {
      verticalLength: vertical ? reach : undefined,
      knob,
      cornerCallout: sketch.layout === "corner_slide" && knob ? (door.role === "return" ? "above" : "below") : undefined,
    })
    if (name) labels.push({ at: captionAt(center, door, lead), text: name })
  })
}

function outerEdge(host: Pane, panes: Pane[]): { lead: number; into: 1 | -1 } {
  const axis = host.role === "return" ? "y" : "x"
  const others = panes.filter((pane) => pane !== host && pane.role === host.role)
  const midOther = others.length
    ? others.reduce((sum, pane) => sum + (pane.a[axis] + pane.b[axis]) / 2, 0) / others.length
    : (host.a[axis] + host.b[axis]) / 2
  const lead = Math.abs(host.a[axis] - midOther) > Math.abs(host.b[axis] - midOther) ? host.a[axis] : host.b[axis]
  const into: 1 | -1 = lead === host.a[axis] ? 1 : -1
  return { lead, into }
}

function leadOf(door: Pane, fixed: Pane | undefined): { axis: "x" | "y"; value: number; into: 1 | -1 } {
  const axis = door.role === "return" ? "y" : "x"
  const fixedMid = fixed ? (fixed.a[axis] + fixed.b[axis]) / 2 : (door.a[axis] + door.b[axis]) / 2
  const value = Math.abs(door.a[axis] - fixedMid) > Math.abs(door.b[axis] - fixedMid) ? door.a[axis] : door.b[axis]
  const into: 1 | -1 = value === door.a[axis] ? 1 : -1
  return { axis, value, into }
}

function captionAt(center: V3, host: Pane, lead: { axis: "x" | "y"; value: number; into: 1 | -1 }): V3 {
  if (lead.axis === "x") return z0(center.x + lead.into * 130, host.a.y, Math.max(center.z - 240, 180))
  return z0(host.a.x, center.y + lead.into * 130, Math.max(center.z - 240, 180))
}

function heightClear(center: V3, lead: number, axis: "x" | "y"): V3 {
  const at = axis === "x" ? center.x : center.y
  const into = at >= lead ? 1 : -1
  const far = Math.abs(at - lead) > 120
  const mark = far ? at + into * 200 : lead
  return axis === "x" ? z0(mark, center.y, center.z * 0.5) : z0(center.x, mark, center.z * 0.5)
}

function pushHardwareDims(
  dims: Model["dims"],
  center: V3,
  lead: number,
  axis: "x" | "y",
  bar?: { verticalLength?: number; knob?: boolean; cornerCallout?: "below" | "above" },
) {
  const along = Math.abs((axis === "x" ? center.x : center.y) - lead)
  const height = Math.round(center.z)
  const short = along < 140
  if (bar?.knob && bar.cornerCallout) {
    const into = (axis === "x" ? center.x : center.y) - lead >= 0 ? 1 : -1
    const shift = axis === "x" ? 90 : 170
    const at = (axis === "x" ? center.x : center.y) + into * shift
    dims.push({
      a: axis === "x" ? z0(at, center.y, 0) : z0(center.x, at, 0),
      b: axis === "x" ? z0(at, center.y, center.z) : z0(center.x, at, center.z),
      text: String(height),
      offset: 0,
      along: axis === "y" ? 0.62 : 0.28,
      knobAt: center,
    })
  } else {
    dims.push({
      a: z0(center.x, center.y, 0),
      b: z0(center.x, center.y, center.z),
      text: String(height),
      offset: axis === "y" ? 22 : (short ? 18 : 8),
      along: axis === "x" ? 0.24 : 0.4,
      avoid: [heightClear(center, lead, axis)],
      clearRadius: bar?.knob ? style.knobPaperRadius : undefined,
    })
  }
  if (along < 1) return
  let z = center.z
  if (bar?.verticalLength) {
    const below = center.z - bar.verticalLength / 2 - 70
    z = below >= 90 ? below : center.z + bar.verticalLength / 2 + 70
  } else if (bar?.cornerCallout === "below") {
    z = Math.max(center.z - 170, 140)
  } else if (bar?.cornerCallout === "above") {
    z = center.z + 170
  }
  dims.push(axis === "x"
    ? { a: z0(lead, center.y, z), b: z0(center.x, center.y, z), text: String(Math.round(along)), offset: short ? 4 : 9, beside: bar?.cornerCallout === "below" ? "down" as const : undefined }
    : { a: z0(center.x, lead, z), b: z0(center.x, center.y, z), text: String(Math.round(along)), offset: short ? 4 : 16, shelf: bar?.cornerCallout === "above" })
}

function slideBar(door: Pane, fixed: Pane | undefined, edge: number, z: number, length: number, type: "horizontal" | "vertical"): Seg {
  const center = slideAnchor(door, fixed, edge, z)
  if (type === "vertical") {
    return { a: z0(center.x, center.y, z - length / 2), b: z0(center.x, center.y, z + length / 2) }
  }
  if (door.role === "return") {
    return { a: z0(center.x, center.y - length / 2, z), b: z0(center.x, center.y + length / 2, z) }
  }
  return { a: z0(center.x - length / 2, center.y, z), b: z0(center.x + length / 2, center.y, z) }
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
    wallFaces: [],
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
    towel: null,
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
