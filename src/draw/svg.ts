import { drawing, finishes, glassTints, hardware, limits, sheet } from "@/config"
import { autoPanels } from "@/domain/panels"
import { formTitle, sheetCaption, sizeLine } from "@/domain/text"
import { hingeCenters, hingeCount } from "@/domain/hinges"
import type { Sketch } from "@/domain/types"
import {
  along,
  barSegments,
  framesOf,
  handlePoint,
  hingePoint,
  type BarSeg,
  type Frame,
} from "@/draw/frames"
import { project } from "@/draw/project"
import {
  add3,
  cross3,
  dist3,
  mul3,
  norm3,
  sub3,
  v3,
  type Vec2,
  type Vec3,
} from "@/draw/vec"

type Face = { pts: Vec3[]; fill: string; stroke: string; sw: number; part?: string; extra?: string }

const UP = v3(0, 1, 0)

export function renderSheet(sketch: Sketch): string {
  const frames = framesOf(sketch)
  const bars = barSegments(frames, sketch.heightMm)
  const tint = glassTints[sketch.glass.tint]?.fill ?? glassTints.clear.fill
  const finish = finishes[sketch.finish] ?? finishes.chrome
  const faces: Face[] = []
  faces.push(...walls(sketch, frames, bars))

  const ordered = [...frames].sort((a, b) => b.zShift - a.zShift)
  for (const frame of ordered) {
    faces.push(...glassFaces(frame, sketch, tint))
    if (frame.role === "fixed") faces.push(...profileFace(frame, sketch, finish.fill, finish.stroke))
  }

  if (sketch.form === "inline-sliding") {
    faces.push(...trackFaces(sketch, finish.fill, finish.stroke))
    faces.push(...channelFaces(sketch, finish.fill, finish.stroke))
  }

  const cloud = [
    ...faces.flatMap((f) => f.pts),
    ...bars.flatMap((b) => [b.from, b.to, add3(b.to, v3(0, -hardware.barWallPatchHeightMm, 0))]),
    ...frames.flatMap((f) => openingPoints(f)),
    ...frames.flatMap((f) => [add3(f.wall, v3(0, sketch.heightMm, 0)), add3(f.free, v3(0, sketch.heightMm, 0))]),
  ]
  const fit = fitCloud(cloud)
  const P = (p: Vec3) => project(p, fit.origin, fit.scale)

  const body: string[] = []
  body.push(`<rect width="${sheet.widthMm}" height="${sheet.heightMm}" fill="${sheet.paper}"/>`)
  body.push(
    `<rect x="${sheet.frameInsetMm}" y="${sheet.frameInsetMm}" width="${sheet.widthMm - sheet.frameInsetMm * 2}" height="${sheet.heightMm - sheet.frameInsetMm * 2}" fill="none" stroke="${sheet.ink}" stroke-width="0.35"/>`,
  )

  for (const face of faces) {
    body.push(polygon(face.pts.map(P), face.fill, face.stroke, face.sw, face.part, face.extra))
  }
  for (const frame of ordered) {
    body.push(sheen(frame, sketch.heightMm, P))
  }

  for (const bar of bars) {
    body.push(drawBar(bar, P, fit.scale, finish.fill, finish.stroke))
    if (bar.angle === 90 && !barMeetsWall(bar, sketch)) body.push(drawWallPatch(bar, P, finish.stroke))
  }

  for (const frame of frames) {
    if (frame.role === "door" && frame.hingeSide) {
      body.push(...drawHinges(frame, sketch, P, finish.fill, finish.stroke))
      body.push(drawOpening(frame, P))
    }
    if (frame.role === "door" && sketch.form === "inline-sliding") {
      body.push(drawSlideArrow(frame, sketch, P))
    }
    if (sketch.handle.type !== "none" && (frame.role === "door" || sketch.form === "walk-in")) {
      body.push(drawHandle(frame, sketch, P, fit.scale, finish.fill, finish.stroke))
    }
  }

  body.push(...dimensions(sketch, frames, bars, P))
  body.push(titles(sketch))

  return `<svg xmlns="http://www.w3.org/2000/svg" data-part="sheet" data-form="${sketch.form}" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" font-family="Manrope, Arial, sans-serif">
  <defs>
    <pattern id="hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="2.4" stroke="${sheet.hatch}" stroke-width="0.35"/>
    </pattern>
  </defs>
  ${body.filter(Boolean).join("\n  ")}
</svg>`
}

function fitCloud(points: Vec3[]): { origin: Vec2; scale: number } {
  const probe = points.map((p) => project(p, { x: 0, y: 0 }, 1))
  const xs = probe.map((p) => p.x)
  const ys = probe.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const bw = Math.max(1, maxX - minX)
  const bh = Math.max(1, maxY - minY)
  const areaX = sheet.drawSideMm + sheet.dimPadMm
  const areaY = sheet.drawTopMm + 2
  const areaW = sheet.widthMm - areaX - sheet.drawSideMm - sheet.dimPadMm
  const areaH = sheet.heightMm - areaY - sheet.drawBottomMm - sheet.dimPadMm
  const scale = Math.min(areaW / bw, areaH / bh)
  const midX = (minX + maxX) / 2
  const midY = (minY + maxY) / 2
  const cx = areaX + areaW / 2
  const cy = areaY + areaH / 2
  return { scale, origin: { x: cx - scale * midX, y: cy - scale * midY } }
}

function walls(sketch: Sketch, frames: Frame[], bars: BarSeg[]): Face[] {
  const h = sketch.heightMm + hardware.barAboveGlassMm + 8
  const band = drawing.wallBandMm
  const depth = drawing.wallDepthMm
  const faces: Face[] = []
  const push = (origin: Vec3, u: Vec3, nu: number, nv = h) => {
    faces.push({
      pts: quad(origin, u, UP, nu, nv),
      fill: "url(#hatch)",
      stroke: sheet.ink,
      sw: 0.28,
      part: "wall",
    })
  }

  if (sketch.form === "corner-swing") {
    const front = frames[1]
    const side = frames[0]
    const reachX = Math.max(band, ...bars.map((b) => b.to.x - sketch.widthMm), 0)
    const reachZ = Math.max(depth, ...bars.map((b) => b.to.z - sketch.depthMm), 0)
    push(front.wall, v3(1, 0, 0), Math.max(band, reachX))
    push(front.wall, v3(0, 0, 1), Math.min(depth, sketch.depthMm))
    push(add3(front.wall, v3(Math.max(band, reachX), 0, 0)), v3(0, 0, 1), Math.min(depth, sketch.depthMm))
    push(side.wall, v3(-1, 0, 0), band)
    push(side.wall, v3(0, 0, 1), Math.max(band, reachZ))
    push(add3(side.wall, v3(-band, 0, 0)), v3(0, 0, 1), Math.max(band, reachZ))
    const backX = Math.max(sketch.widthMm * 0.45, ...bars.filter((b) => b.angle === 45).map((b) => b.to.x))
    push(v3(0, 0, sketch.depthMm), v3(1, 0, 0), Math.max(backX, band))
  } else if (sketch.form === "walk-in") {
    const frame = frames[0]
    const zMax = sketch.walkIn.barAngle === 45 ? Math.max(depth, ...bars.map((b) => b.to.z)) : depth
    const sideSign = sketch.walkIn.wallSide === "left" ? -1 : 1
    const origin = frame.wall
    push(origin, v3(sideSign, 0, 0), band)
    push(origin, v3(0, 0, 1), zMax)
    push(add3(origin, v3(sideSign * band, 0, 0)), v3(0, 0, 1), zMax)
  } else {
    push(v3(0, 0, 0), v3(-1, 0, 0), band)
    push(v3(0, 0, 0), v3(0, 0, 1), depth)
    push(v3(sketch.widthMm, 0, 0), v3(1, 0, 0), band)
    push(v3(sketch.widthMm, 0, 0), v3(0, 0, 1), depth)
  }
  return faces
}

function glassFaces(frame: Frame, sketch: Sketch, fill: string): Face[] {
  const h = sketch.heightMm
  const t = sketch.glass.thicknessMm
  const a = shift(frame, frame.wall)
  const b = shift(frame, frame.free)
  const n = frame.thickness
  const top = (p: Vec3) => add3(p, v3(0, h, 0))
  const thick = (p: Vec3) => add3(p, mul3(n, t))
  const outer = [a, b, top(b), top(a)]
  const cap = [top(a), top(b), thick(top(b)), thick(top(a))]
  const edge = [b, thick(b), thick(top(b)), top(b)]
  const stroke = sheet.glassStroke
  return [
    { pts: cap, fill: "#f4f7f8", stroke, sw: 0.25, part: "glass-edge" },
    { pts: edge, fill: "#e7eef1", stroke, sw: 0.25, part: "glass-edge" },
    { pts: outer, fill: "#ffffff", stroke: "none", sw: 0, part: "glass-under" },
    { pts: outer, fill, stroke, sw: 0.4, part: "glass", extra: `data-role="${frame.role}"` },
  ]
}

function profileFace(frame: Frame, sketch: Sketch, fill: string, stroke: string): Face[] {
  const h = sketch.heightMm
  const w = hardware.wallProfileMm
  const u = along(frame)
  const a = shift(frame, frame.wall)
  const b = add3(a, mul3(u, w))
  const pts = [a, b, add3(b, v3(0, h, 0)), add3(a, v3(0, h, 0))]
  return [{ pts, fill, stroke, sw: 0.25, part: "profile" }]
}

function trackFaces(sketch: Sketch, fill: string, stroke: string): Face[] {
  const y0 = sketch.heightMm
  const y1 = y0 + hardware.trackHeightMm
  const z0 = -hardware.trackDepthMm
  const z1 = 4
  const x0 = -hardware.trackOverhangMm
  const x1 = sketch.widthMm + hardware.trackOverhangMm
  const box = prism(x0, x1, y0, y1, z0, z1)
  return box.map((pts) => ({
    pts,
    fill,
    stroke,
    sw: 0.3,
    part: "track",
  }))
}

function channelFaces(sketch: Sketch, fill: string, stroke: string): Face[] {
  const h = hardware.uHeightMm
  const d = hardware.uDepthMm
  const lip = hardware.uLipMm
  const x0 = 0
  const x1 = sketch.widthMm
  const parts: Face[] = []
  const add = (pts: Vec3[]) => parts.push({ pts, fill, stroke, sw: 0.28, part: "u-profile" })
  add(prism(x0, x1, -h, -h + lip, -d, 0)[0])
  add([v3(x0, -h, -d), v3(x1, -h, -d), v3(x1, 0, -d), v3(x0, 0, -d)])
  add([v3(x0, -h, -lip), v3(x1, -h, -lip), v3(x1, 0, -lip), v3(x0, 0, -lip)])
  return parts
}

function sheen(frame: Frame, height: number, P: (p: Vec3) => Vec2): string {
  const a = shift(frame, frame.wall)
  const b = shift(frame, frame.free)
  const p1 = add3(mix3(a, b, 0.18), v3(0, height * 0.18, 0))
  const p2 = add3(mix3(a, b, 0.72), v3(0, height * 0.78, 0))
  const A = P(p1)
  const B = P(p2)
  return `<line x1="${n(A.x)}" y1="${n(A.y)}" x2="${n(B.x)}" y2="${n(B.y)}" stroke="${sheet.sheen}" stroke-width="0.7" data-part="sheen"/>`
}

function drawBar(bar: BarSeg, P: (p: Vec3) => Vec2, scale: number, fill: string, stroke: string): string {
  const a = P(bar.from)
  const b = P(bar.to)
  const width = Math.max(0.8, hardware.barDiameterMm * scale)
  const dir = bar.dir
  return `<g data-part="bar" data-angle="${bar.angle}" data-dx="${n(dir.x)}" data-dy="${n(dir.y)}" data-dz="${n(dir.z)}">
    <line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round"/>
    <line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${fill}" stroke-width="${n(Math.max(0.35, width * 0.45))}" stroke-linecap="round"/>
  </g>`
}

function barMeetsWall(bar: BarSeg, sketch: Sketch): boolean {
  if (sketch.form !== "corner-swing") return false
  const nearRight = Math.abs(bar.to.x - sketch.widthMm) < 12 && bar.to.z < 40
  const nearBack = Math.abs(bar.to.z - sketch.depthMm) < 12 && bar.to.x < 40
  return nearRight || nearBack
}

function drawWallPatch(bar: BarSeg, P: (p: Vec3) => Vec2, stroke: string): string {
  const side = norm3(cross3(bar.dir, UP))
  const half = hardware.barWallPatchMm / 2
  const tall = Math.min(hardware.barWallPatchHeightMm, 90)
  const beyond = add3(bar.to, mul3(bar.dir, 6))
  const origin = add3(add3(beyond, mul3(side, -half)), v3(0, -tall + 36, 0))
  const pts = quad(origin, side, UP, hardware.barWallPatchMm, tall).map(P)
  return polygon(pts, "url(#hatch)", stroke, 0.28, "bar-wall")
}

function drawHinges(frame: Frame, sketch: Sketch, P: (p: Vec3) => Vec2, fill: string, stroke: string): string[] {
  const count = hingeCount(sketch.heightMm, frame.widthMm)
  const centers = hingeCenters(sketch.heightMm, count)
  const pivot = hingePoint(frame)
  const other = same(pivot, frame.wall) ? frame.free : frame.wall
  const into = norm3(sub3(other, pivot))
  const leaf = hardware.hingeLeafMm
  return centers.map((y) => {
    const base = shift(frame, add3(pivot, v3(0, y - leaf.tall / 2, 0)))
    const pts = quad(base, into, UP, leaf.along, leaf.tall).map(P)
    const barrelBase = shift(frame, add3(add3(pivot, mul3(into, -leaf.barrel / 2)), v3(0, y - leaf.tall / 2, 0)))
    const barrel = quad(barrelBase, into, UP, leaf.barrel, leaf.tall).map(P)
    return `<g data-part="hinge">${polygon(barrel, stroke, stroke, 0.2)}${polygon(pts, fill, stroke, 0.25)}</g>`
  })
}

function drawOpening(frame: Frame, P: (p: Vec3) => Vec2): string {
  const pts = openingPoints(frame).map(P)
  if (pts.length < 2) return ""
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join(" ")
  const tip = pts[pts.length - 1]
  const prev = pts[pts.length - 2]
  const label = frame.swing === "out" ? "наружу" : "внутрь"
  const text = add2(tip, mul2(norm2(sub2(tip, prev)), 6))
  return `<path d="${d}" fill="none" stroke="${sheet.ink}" stroke-width="0.35" data-part="opening" data-swing="${frame.swing}"/>
    ${arrowHead(tip, sub2(tip, prev), drawing.dimArrowMm)}
    <text x="${n(text.x)}" y="${n(text.y)}" font-size="2.6" fill="${sheet.muted}" text-anchor="middle">${esc(label)}</text>`
}

function drawSlideArrow(frame: Frame, sketch: Sketch, P: (p: Vec3) => Vec2): string {
  const dir = slideSign(frame, sketch)
  const mid = mix3(frame.wall, frame.free, 0.5)
  const y = sketch.heightMm * 0.55
  const len = Math.min(160, frame.widthMm * 0.45)
  const a = shift(frame, add3(mid, v3((-dir * len) / 2, y, 0)))
  const b = shift(frame, add3(mid, v3((dir * len) / 2, y, 0)))
  const A = P(a)
  const B = P(b)
  return `<line x1="${n(A.x)}" y1="${n(A.y)}" x2="${n(B.x)}" y2="${n(B.y)}" stroke="${sheet.ink}" stroke-width="0.4" data-part="slide-arrow"/>${arrowHead(B, sub2(B, A), 2.4)}`
}

function drawHandle(
  frame: Frame,
  sketch: Sketch,
  P: (p: Vec3) => Vec2,
  scale: number,
  fill: string,
  stroke: string,
): string {
  const anchor = handleAnchor(frame)
  const center = shift(frame, add3(anchor, v3(0, sketch.heightMm / 2, 0)))
  if (sketch.handle.type === "knob" || sketch.handle.type === "square") {
    const c = P(center)
    const r = Math.max(2.1, (hardware.knobSizeMm / 2) * scale)
    if (sketch.handle.type === "knob") {
      return `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="0.3" data-part="handle" data-type="knob"/>`
    }
    const s = r * 1.7
    return `<rect x="${n(c.x - s / 2)}" y="${n(c.y - s / 2)}" width="${n(s)}" height="${n(s)}" rx="0.6" fill="${fill}" stroke="${stroke}" stroke-width="0.3" data-part="handle" data-type="square"/>`
  }
  const length = clamp(sketch.handle.lengthMm, limits.handleLengthMm.min, limits.handleLengthMm.max)
  const halfL = length / 2
  const halfW = hardware.handleWidthMm / 2
  const into = handleInto(frame)
  const base = add3(center, add3(mul3(into, -halfW), v3(0, -halfL, 0)))
  const pts = quad(base, into, UP, hardware.handleWidthMm, length).map(P)
  const mark = polygon(pts, fill, stroke, 0.3, "handle", `data-type="bar" data-length="${length}"`)
  const dim = dimension(
    P(add3(center, v3(0, -halfL, 0))),
    P(add3(center, v3(0, halfL, 0))),
    String(length),
    length,
    7,
  )
  return mark + dim
}

function dimensions(sketch: Sketch, frames: Frame[], bars: BarSeg[], P: (p: Vec3) => Vec2): string[] {
  const h = sketch.heightMm
  const out: string[] = []
  if (sketch.form === "corner-swing") {
    const front = frames[1]
    const side = frames[0]
    out.push(
      dimension(
        P(v3(Math.min(front.wall.x, front.free.x), 0, 0)),
        P(v3(Math.max(front.wall.x, front.free.x), 0, 0)),
        String(sketch.widthMm),
        sketch.widthMm,
        drawing.dimOffsetMm,
      ),
    )
    out.push(
      dimension(
        P(v3(sketch.widthMm, 0, 0)),
        P(v3(sketch.widthMm, h, 0)),
        String(h),
        h,
        drawing.dimOffsetMm + 1,
      ),
    )
    out.push(
      dimension(P(side.free), P(add3(side.wall, v3(0, 0, 0))), String(sketch.depthMm), sketch.depthMm, drawing.dimOffsetMm),
    )
  } else if (sketch.form === "walk-in") {
    const frame = frames[0]
    const x0 = Math.min(frame.wall.x, frame.free.x)
    const x1 = Math.max(frame.wall.x, frame.free.x)
    out.push(dimension(P(v3(x0, 0, 0)), P(v3(x1, 0, 0)), String(sketch.widthMm), sketch.widthMm, drawing.dimOffsetMm))
    out.push(dimension(P(v3(x1, 0, 0)), P(v3(x1, h, 0)), String(h), h, drawing.dimOffsetMm))
  } else {
    out.push(dimension(P(v3(0, 0, 0)), P(v3(sketch.widthMm, 0, 0)), String(sketch.widthMm), sketch.widthMm, drawing.dimOffsetMm + 6))
    out.push(
      dimension(P(v3(sketch.widthMm, 0, 0)), P(v3(sketch.widthMm, h, 0)), String(h), h, drawing.dimOffsetMm),
    )
    let x = 0
    const panels = sketch.sliding.panels.length ? sketch.sliding.panels : autoPanels(sketch)
    for (const panel of panels) {
      const x1 = x + panel.widthMm
      out.push(dimension(P(v3(x, 0, 0)), P(v3(x1, 0, 0)), String(panel.widthMm), panel.widthMm, drawing.dimOffsetMm))
      x = x1
    }
  }
  for (const bar of bars) {
    if (bar.angle !== 90) continue
    const length = Math.round(dist3(bar.from, bar.to))
    if (length === sketch.widthMm || length === sketch.depthMm) continue
    out.push(dimension(P(bar.from), P(bar.to), String(length), length, 6))
  }
  return out
}

function titles(sketch: Sketch): string {
  const caption = sheetCaption(sketch)
  return `<text x="16" y="16" font-size="${drawing.titleMm}" font-weight="700" fill="${sheet.ink}">Эскиз</text>
    <text x="16" y="22" font-size="${drawing.subtitleMm}" font-weight="600" fill="${sheet.ink}">${esc(formTitle(sketch))}</text>
    <text x="16" y="27.2" font-size="${drawing.captionMm}" fill="${sheet.muted}">${esc(sizeLine(sketch))}</text>
    <text x="16" y="32.4" font-size="2.45" fill="${sheet.muted}">${esc(caption)}</text>
    <text x="${sheet.widthMm - 16}" y="${sheet.heightMm - 12}" font-size="${drawing.noteMm}" fill="${sheet.muted}" text-anchor="end">Размеры в миллиметрах</text>`
}

function openingPoints(frame: Frame): Vec3[] {
  if (frame.role !== "door" || !frame.hingeSide || !frame.swing) return []
  const hinge = hingePoint(frame)
  const edge = same(hinge, frame.wall) ? frame.free : frame.wall
  const closed = norm3(sub3(edge, hinge))
  const out = frame.swing === "out" ? frame.outward : mul3(frame.outward, -1)
  const reach = hardware.openingReachMm
  const steps = 12
  const max = (hardware.openingArcDeg * Math.PI) / 180
  const pts: Vec3[] = []
  const y = 70
  for (let i = 0; i <= steps; i++) {
    const t = (max * i) / steps
    const p = add3(edge, add3(mul3(out, Math.sin(t) * reach), mul3(closed, (Math.cos(t) - 1) * reach * 0.35)))
    pts.push(add3(p, v3(0, y, 0)))
  }
  return pts
}

function slideSign(frame: Frame, sketch: Sketch): number {
  const { position, movingCount, doorSide, slideDirection } = sketch.sliding
  const mid = (frame.wall.x + frame.free.x) / 2
  if (movingCount === 2 && position === "centre") return mid < sketch.widthMm / 2 ? -1 : 1
  if (position === "side") return doorSide === "left" ? 1 : -1
  return slideDirection === "right" ? 1 : -1
}

function handleAnchor(frame: Frame): Vec3 {
  if (frame.handleAt === "center") return mix3(frame.wall, frame.free, 0.5)
  const edge = handlePoint(frame)
  const other = same(edge, frame.wall) ? frame.free : frame.wall
  return add3(edge, mul3(norm3(sub3(other, edge)), hardware.handleInsetMm))
}

function handleInto(frame: Frame): Vec3 {
  if (frame.handleAt === "center") return norm3(sub3(frame.free, frame.wall))
  const edge = handlePoint(frame)
  const other = same(edge, frame.wall) ? frame.free : frame.wall
  return norm3(sub3(other, edge))
}

function dimension(a: Vec2, b: Vec2, label: string, value: number, offset: number): string {
  const delta = sub2(b, a)
  const len = Math.hypot(delta.x, delta.y) || 1
  const ux = delta.x / len
  const uy = delta.y / len
  let nx = -uy
  let ny = ux
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const center = { x: sheet.widthMm / 2, y: sheet.heightMm / 2 + 10 }
  const plus = { x: mid.x + nx, y: mid.y + ny }
  const minus = { x: mid.x - nx, y: mid.y - ny }
  if (dist2(minus, center) > dist2(plus, center)) {
    nx = -nx
    ny = -ny
  }
  const a2 = { x: a.x + nx * offset, y: a.y + ny * offset }
  const b2 = { x: b.x + nx * offset, y: b.y + ny * offset }
  const gap = 1.1
  const ext = 1.5
  const a1 = { x: a.x + nx * gap, y: a.y + ny * gap }
  const b1 = { x: b.x + nx * gap, y: b.y + ny * gap }
  const a3 = { x: a2.x + nx * ext, y: a2.y + ny * ext }
  const b3 = { x: b2.x + nx * ext, y: b2.y + ny * ext }
  const text = clampText({
    x: (a2.x + b2.x) / 2 + nx * 2.6,
    y: (a2.y + b2.y) / 2 + ny * 1.2 + 1.1,
  })
  return `<g data-part="dim" data-value="${value}">
    <line x1="${n(a1.x)}" y1="${n(a1.y)}" x2="${n(a3.x)}" y2="${n(a3.y)}" stroke="${sheet.dim}" stroke-width="0.18"/>
    <line x1="${n(b1.x)}" y1="${n(b1.y)}" x2="${n(b3.x)}" y2="${n(b3.y)}" stroke="${sheet.dim}" stroke-width="0.18"/>
    <line x1="${n(a2.x)}" y1="${n(a2.y)}" x2="${n(b2.x)}" y2="${n(b2.y)}" stroke="${sheet.dim}" stroke-width="0.22"/>
    ${arrowHead(a2, { x: ux, y: uy }, drawing.dimArrowMm)}
    ${arrowHead(b2, { x: -ux, y: -uy }, drawing.dimArrowMm)}
    <text x="${n(text.x)}" y="${n(text.y)}" font-size="${drawing.dimTextMm}" fill="${sheet.ink}" text-anchor="middle">${esc(label)}</text>
  </g>`
}

function arrowHead(tip: Vec2, dir: Vec2, size: number): string {
  const u = norm2(dir)
  const left = { x: -u.y, y: u.x }
  const p2 = add2(tip, add2(mul2(u, -size), mul2(left, size * 0.38)))
  const p3 = add2(tip, add2(mul2(u, -size), mul2(left, -size * 0.38)))
  return `<polygon points="${n(tip.x)},${n(tip.y)} ${n(p2.x)},${n(p2.y)} ${n(p3.x)},${n(p3.y)}" fill="${sheet.ink}"/>`
}

function polygon(pts: Vec2[], fill: string, stroke: string, sw: number, part?: string, extra = ""): string {
  const points = pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  const attr = part ? ` data-part="${part}"` : ""
  return `<polygon points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${attr} ${extra}/>`
}

function quad(origin: Vec3, u: Vec3, v: Vec3, nu: number, nv: number): Vec3[] {
  const uu = mul3(norm3(u), nu)
  const vv = mul3(norm3(v), nv)
  return [origin, add3(origin, uu), add3(add3(origin, uu), vv), add3(origin, vv)]
}

function prism(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Vec3[][] {
  const p = (x: number, y: number, z: number) => v3(x, y, z)
  return [
    [p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0)],
    [p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)],
    [p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1), p(x1, y1, z0)],
  ]
}

function shift(frame: Frame, p: Vec3): Vec3 {
  return { x: p.x, y: p.y, z: p.z + frame.zShift }
}

function same(a: Vec3, b: Vec3): boolean {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01
}

function mix3(a: Vec3, b: Vec3, t: number): Vec3 {
  return add3(mul3(a, 1 - t), mul3(b, t))
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampText(p: Vec2): Vec2 {
  return {
    x: Math.min(sheet.widthMm - 7, Math.max(7, p.x)),
    y: Math.min(sheet.heightMm - 8, Math.max(14, p.y)),
  }
}

function n(v: number): string {
  if (!Number.isFinite(v)) return "0"
  return (Math.round(v * 100) / 100).toString()
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function add2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y }
}
function sub2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y }
}
function mul2(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s }
}
function norm2(a: Vec2): Vec2 {
  const l = Math.hypot(a.x, a.y) || 1
  return mul2(a, 1 / l)
}
function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
