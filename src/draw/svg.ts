import { projection, scaleSeries, sheet, style } from "@/config"
import { glassOf, metalOf, type GlassTone, type Metal } from "@/domain/finish"
import { enclosureOf } from "@/domain/enclosure"
import { cornerGlasses, resolve, slidingOverall, type Model, type V3 } from "@/domain/resolve"
import type { Sketch } from "@/domain/types"

type P2 = { x: number; y: number }

const RAD = (projection.angleDeg * Math.PI) / 180
const COS = Math.cos(RAD)
const SIN = Math.sin(RAD)

export function renderSheet(sketch: Sketch, lift = 0): string {
  const model = resolve(sketch)
  const rawPts = collect(model)
  const projected = rawPts.map((item) => raw(item.p, item.sign))
  const minX = Math.min(...projected.map((p) => p.x))
  const maxX = Math.max(...projected.map((p) => p.x))
  const minY = Math.min(...projected.map((p) => p.y))
  const maxY = Math.max(...projected.map((p) => p.y))
  const hasPlan = sketch.bar?.mode === "wall_90" || sketch.bar?.mode === "wall_45" || sketch.bar?.mode === "stabilizer"
  const area = hasPlan
    ? { x0: 28, y0: 88 + lift, x1: sheet.widthMm - 28, y1: 242 }
    : { x0: 32, y0: 36 + lift, x1: sheet.widthMm - 32, y1: 248 }
  const scale = chooseScale(sketch, maxX - minX, maxY - minY, area.x1 - area.x0, area.y1 - area.y0)
  const ox = (area.x0 + area.x1) / 2 - (scale * (minX + maxX)) / 2
  const oy = (area.y0 + area.y1) / 2 - (scale * (minY + maxY)) / 2
  const P = (v: V3): P2 => {
    const q = raw(v, model.depthSign)
    return { x: ox + q.x * scale, y: oy + q.y * scale }
  }
  const svgP = (v: V3): P2 => {
    const p = P(v)
    return { x: p.x, y: sheet.heightMm - p.y }
  }
  const svgR = (v: V3): P2 => {
    const q = raw(v, 1)
    return { x: ox + q.x * scale, y: sheet.heightMm - (oy + q.y * scale) }
  }
  const at = (v: V3, wing?: "right") => (wing === "right" ? svgR(v) : svgP(v))

  const metal = metalOf(sketch)
  const glass = glassOf(sketch)
  const parts: string[] = []
  parts.push(frame())
  parts.push(header(sketch))
  if (sketch.layout === "trapezoid" && !hasPlan) parts.push(planView(sketch))

  for (const wall of model.walls) parts.push(hatch(wall.map(svgP)))
  for (const wall of model.rightWalls ?? []) parts.push(hatch(wall.map(svgR)))
  if (model.profile) parts.push(profileStrip(svgP(model.profile.a), svgP(model.profile.b), metal.fill, metal.stroke))
  for (const band of trackBands(model)) {
    const face = [band.near.a, band.near.b, band.far.b, band.far.a].map(svgP)
    parts.push(poly(face, metal.track, metal.stroke, 0.35, `data-part="track-face" fill-opacity="1"`))
    const bottomA = svgP(band.far.a)
    const bottomB = svgP(band.far.b)
    parts.push(`<line data-part="track" x1="${n(bottomA.x)}" y1="${n(bottomA.y)}" x2="${n(bottomB.x)}" y2="${n(bottomB.y)}" stroke="${metal.stroke}" stroke-width="0.55"/>`)
  }
  for (const roller of model.rollers) {
    const p = svgP(roller)
    parts.push(`<circle data-part="roller" cx="${n(p.x)}" cy="${n(p.y)}" r="1.7" fill="${metal.fill}" fill-opacity="1" stroke="${metal.stroke}" stroke-width="0.28"/>`)
  }

  const returns = model.panes.filter((p) => p.role === "return" && p.kind !== "sliding")
  const rights = model.panes.filter((p) => p.role === "right" && p.kind !== "sliding")
  const fronts = model.panes.filter((p) => p.role === "front" && p.kind !== "sliding")
  model.panes.forEach((pane, index) => {
    if (pane.kind === "sliding") parts.push(paneFaces(pane, model, svgP, pane.role === "return", index, glass))
  })
  for (const pane of returns) parts.push(paneFaces(pane, model, svgP, true, model.panes.indexOf(pane), glass))
  for (const pane of rights) parts.push(paneFaces(pane, model, svgR, true, model.panes.indexOf(pane), glass, 1))
  for (const pane of fronts) parts.push(paneFaces(pane, model, svgP, false, model.panes.indexOf(pane), glass))
  for (const edge of hiddenDoorEdges(model)) {
    const a = svgP(edge.a)
    const b = svgP(edge.b)
    parts.push(`<line data-part="hidden-edge" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="0.45" stroke-dasharray="1.3 0.9"/>`)
  }
  if (model.joint) {
    const a = svgP(model.joint.a)
    const b = svgP(model.joint.b)
    parts.push(`<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="${style.jointStroke}" data-part="joint"/>`)
  }
  if (model.uProfile) parts.push(channel(svgP(model.uProfile.a), svgP(model.uProfile.b), "u-profile", metal.fill, metal.stroke))
  if (model.returnUProfile) parts.push(channel(svgP(model.returnUProfile.a), svgP(model.returnUProfile.b), "u-profile", metal.fill, metal.stroke))
  for (const alt of model.altBottom) {
    const a = svgP(alt.seg.a)
    const b = svgP(alt.seg.b)
    parts.push(`<line data-part="${alt.kind}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="0.7"/>`)
    parts.push(text((a.x + b.x) / 2, (a.y + b.y) / 2 + 3.2, alt.kind === "101-A" ? "101-А" : "101-2", 6.2, style.muted))
  }
  for (const seal of model.seals) {
    const a = svgP(seal.a)
    const b = svgP(seal.b)
    parts.push(`<line data-part="seal" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.accent2}" stroke-width="0.45" stroke-dasharray="1.2 0.8"/>`)
  }

  for (const hinge of model.hinges) {
    const p = svgP(hinge)
    parts.push(
      `<rect data-part="hinge" data-x="${n(hinge.x)}" data-y="${n(hinge.y)}" data-z="${n(hinge.z)}" x="${n(p.x - style.hingePaper.w / 2)}" y="${n(p.y - style.hingePaper.h / 2)}" width="${style.hingePaper.w}" height="${style.hingePaper.h}" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.22"/>`,
    )
  }

  let sideKnobPaper: P2 | null = null
  let frontKnobPaper: P2 | null = null
  let sideCornerX: number | null = null
  if (model.handle?.type === "knob") {
    const drawn = model.handle.at.map((at) => ({ at, host: knobHost(at, model.panes), p: svgP(at) }))
    const frontKnob = drawn.find((knob) => knob.host?.role !== "return")
    for (const knob of drawn) {
      const id = knob.host ? ` data-id="${knob.host.id}"` : ""
      if (knob.host?.role === "return") {
        const glass = polygonById(parts, knob.host.id)
        const joint = parts.find((part) => part.includes('data-part="joint"'))
        const jointX = joint ? Number(/x1="([^"]+)"/.exec(joint)?.[1]) : null
        const spot = sideCircleCenter(glass, frontKnob?.p.y ?? knob.p.y, jointX)
        sideKnobPaper = spot
        sideCornerX = glass ? Math.max(...glass.map((point) => point.x)) : knob.p.x
        parts.push(knobMark(spot.x, spot.y, id, metal))
      } else {
        frontKnobPaper = knob.p
        parts.push(knobMark(knob.p.x, knob.p.y, id, metal))
      }
    }
  }
  for (const grip of model.grips) {
    const a = svgP(grip.a)
    const b = svgP(grip.b)
    const length = model.handle && model.handle.type !== "knob" ? model.handle.length : ""
    parts.push(`<line data-part="finish-edge" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${metal.stroke}" stroke-width="${style.handleStroke + 0.45}" stroke-linecap="butt"/>`)
    parts.push(`<line data-part="handle" data-type="bar" data-length="${length}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${metal.fill}" stroke-width="${style.handleStroke}" stroke-linecap="butt"/>`)
    for (const end of [grip.a, grip.b]) {
      const host = { ...end, y: 0 }
      const g = svgP(host)
      const e = svgP(end)
      parts.push(`<line data-part="finish-edge" x1="${n(g.x)}" y1="${n(g.y)}" x2="${n(e.x)}" y2="${n(e.y)}" stroke="${metal.stroke}" stroke-width="1.45"/>`)
      parts.push(`<line data-part="handle" x1="${n(g.x)}" y1="${n(g.y)}" x2="${n(e.x)}" y2="${n(e.y)}" stroke="${metal.fill}" stroke-width="1.05"/>`)
      parts.push(`<circle data-part="handle" cx="${n(e.x)}" cy="${n(e.y)}" r="0.9" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.18"/>`)
    }
  }

  if (model.swingArrow) {
    const a = svgP(model.swingArrow.from)
    const b = svgP(model.swingArrow.to)
    const mid = svgP(model.swingArrow.labelAt)
    const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 7 }
    const arc = quadraticPoints(a, c, b)
    parts.push(
      `<polyline data-part="opening" fill="none" stroke="${style.accent}" stroke-width="0.42" points="${arc.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}"/>`,
    )
    parts.push(arrowHead(b, { x: b.x - c.x, y: b.y - c.y }, style.accent))
    const word = nudgeLabel(mid, model.swingArrow.label, 7.4, parts, mid)
    parts.push(text(word.x, word.y, model.swingArrow.label, 7.4, style.accent))
  }
  for (const arrow of model.slideArrows) {
    const a = svgP(arrow.a)
    const b = svgP(arrow.b)
    parts.push(`<line data-part="slide-arrow" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.accent}" stroke-width="0.42"/>`)
    parts.push(arrowHead(b, { x: b.x - a.x, y: b.y - a.y }, style.accent))
  }

  for (const face of model.wallFaces ?? []) {
    const pts = face.points.map((point, index) => {
      const far = index === 1 || index === 2
      return at(point, far ? (face.farWing ?? face.wing) : face.wing)
    })
    parts.push(depthFaceMark(pts))
  }
  for (const edge of model.bars.filter((bar) => bar.profile === "wall-edge")) {
    const a = at(edge.a, edge.wing)
    const b = at(edge.b, edge.endWing ?? edge.wing)
    parts.push(`<line data-part="wall-edge" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.wallEdge}" stroke-width="0.32"/>`)
  }
  const stabBars = model.bars.filter((bar) => bar.profile === "stabilizer")
  for (let i = 0; i + 1 < stabBars.length; i += 2) {
    const channel = stabBars[i]
    const arm = stabBars[i + 1]
    const wing = channel.wing
    const thick = Math.max(1.2, 20 * scale)
    const shelf = at(channel.a, wing)
    const bend = at(channel.b, wing)
    const tip = at(arm.b, wing)
    parts.push(stabilizerRibbon(shelf, bend, tip, thick, metal))
    const plate = stabilizerPlate(bend, tip, thick)
    parts.push(
      `<ellipse data-part="stabilizer" cx="${n(plate.x)}" cy="${n(plate.y)}" rx="${n(plate.rx)}" ry="${n(plate.ry)}" transform="rotate(${n(plate.angle)} ${n(plate.x)} ${n(plate.y)})" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.22"/>`,
    )
  }
  for (const bar of model.bars) {
    if (bar.profile === "stabilizer" || bar.profile === "wall-edge") continue
    const a = at(bar.a, bar.wing)
    const b = at(bar.b, bar.endWing ?? bar.wing)
    const tube = bar.profile === "tube"
    const width = tube ? Math.max(style.barStroke, 1.9) : style.barStroke
    const cap = tube ? "round" : "butt"
    let pa = a
    let pb = b
    if (tube) {
      const onEdge = at({ ...bar.a, z: model.height }, bar.wing)
      const up = { x: a.x - onEdge.x, y: a.y - onEdge.y }
      const got = Math.hypot(up.x, up.y)
      const need = width / 2 + 2.1
      if (got > 0.2 && got < need) {
        const k = (need - got) / got
        const shift = { x: up.x * k, y: up.y * k }
        pa = { x: a.x + shift.x, y: a.y + shift.y }
        pb = { x: b.x + shift.x, y: b.y + shift.y }
      }
    }
    parts.push(
      `<line data-part="finish-edge" x1="${n(pa.x)}" y1="${n(pa.y)}" x2="${n(pb.x)}" y2="${n(pb.y)}" stroke="${metal.stroke}" stroke-width="${width + 0.55}" stroke-linecap="${cap}"/>`,
    )
    parts.push(
      `<line data-part="bar" data-profile="bar" data-ax="${n(bar.a.x)}" data-ay="${n(bar.a.y)}" data-az="${n(bar.a.z)}" data-bx="${n(bar.b.x)}" data-by="${n(bar.b.y)}" data-bz="${n(bar.b.z)}" x1="${n(pa.x)}" y1="${n(pa.y)}" x2="${n(pb.x)}" y2="${n(pb.y)}" stroke="${metal.fill}" stroke-width="${width}" stroke-linecap="${cap}"/>`,
    )
    if (tube) {
      parts.push(`<line data-part="bar-highlight" x1="${n(pa.x)}" y1="${n(pa.y)}" x2="${n(pb.x)}" y2="${n(pb.y)}" stroke="#F7F4EE" stroke-width="${n(width * 0.34)}" stroke-linecap="round"/>`)
    }
    if (tube && bar.angle) parts.push(angleGlyph(pa, pb, bar.angle))
  }
  for (const fit of model.fittings) {
    if (fit.profile === "stabilizer") continue
    const p = at(fit.at, fit.wing)
    if (fit.profile === "clamp") {
      parts.push(edgeClamp(fit.at, fit.wing, at, model.height, metal))
      continue
    }
    if (fit.profile === "flange") {
      const outer = Math.max(1.85, fit.size * 0.72)
      const inner = outer * 0.42
      parts.push(`<circle data-part="fitting" data-plate="1" cx="${n(p.x)}" cy="${n(p.y)}" r="${n(outer)}" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.22"/>`)
      parts.push(`<circle data-part="flange-ring" cx="${n(p.x)}" cy="${n(p.y)}" r="${n(inner)}" fill="none" stroke="${metal.stroke}" stroke-width="0.18"/>`)
      continue
    }
    const w = fit.plate ? fit.size * 2.2 : fit.size
    const h = fit.plate ? fit.size * 1.15 : fit.size
    parts.push(
      `<rect data-part="fitting" data-plate="${fit.plate ? "1" : "0"}" data-x="${n(fit.at.x)}" data-y="${n(fit.at.y)}" data-z="${n(fit.at.z)}" x="${n(p.x - w / 2)}" y="${n(p.y - h / 2)}" width="${n(w)}" height="${n(h)}" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.22"/>`,
    )
  }
  if (model.cornerJoint) {
    const p = svgP(model.cornerJoint)
    const s = style.cornerFittingPaper
    parts.push(
      `<rect data-part="corner-joint" data-x="${n(model.cornerJoint.x)}" data-y="${n(model.cornerJoint.y)}" data-z="${n(model.cornerJoint.z)}" x="${n(p.x - s / 2)}" y="${n(p.y - s / 2)}" width="${s}" height="${s}" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.22"/>`,
    )
  }
  for (const dim of model.dims) {
    if (dim.shelf && sideKnobPaper && sideCornerX != null) {
      const joint = parts.find((part) => part.includes('data-part="joint"'))
      const jointX = joint ? Number(/x1="([^"]+)"/.exec(joint)?.[1]) : null
      const caption = flatOffsetDim(sideCornerX, sideKnobPaper.x, sideKnobPaper.y + style.knobPaperRadius + 28, dim.text)
      parts.push(caption.markup)
      if (jointX != null) openJoint(parts, jointX, caption.top, caption.bottom)
      continue
    }
    if (dim.knobAt && sketch.layout === "corner_slide") {
      const knob = dim.knobAt.y < 80 ? frontKnobPaper : sideKnobPaper
      if (knob) {
        const floor = Math.max(...["front-door", "return-door"].flatMap((id) => (polygonById(parts, id) ?? []).map((point) => point.y)))
        const sideOnRight = model.panes.some((pane) => pane.role === "return" && pane.a.x > 100)
        parts.push(paperHeightDim(knob, floor, dim.text, dim.knobAt.y < 80 ? (sideOnRight ? -1 : 1) : -1))
        continue
      }
    }
    const project = dim.wing === "right" ? svgR : svgP
    const avoid = [...(dim.avoidHinges ? model.hinges.map(project) : []), ...(dim.avoid ?? []).map(project)]
    parts.push(dimension(project(dim.a), project(dim.b), dim.text, dim.offset, dim.along ?? 0.5, avoid, parts, dim.clearRadius, dim.knobAt ? project(dim.knobAt) : undefined, dim.shelf, dim.beside))
  }
  for (const fit of model.fittings) {
    if (!fit.label) continue
    const anchor = at(fit.at, fit.wing)
    const placed = nudgeLabel(anchor, fit.label, 6.8, parts, { x: anchor.x, y: anchor.y + 12 })
    parts.push(text(placed.x, placed.y, fit.label, 6.8, style.barDark))
  }
  for (const [index, pane] of model.panes.entries()) {
    const p = pane.role === "right" ? svgR(pane.labelAt) : svgP(pane.labelAt)
    const id = paneId(pane, index)
    const paperSpan = pane.role === "front" ? pane.width * scale : 999
    const vertical =
      pane.role === "return" ||
      pane.role === "right" ||
      paperSpan < pane.label.length * 1.8 ||
      (Boolean(model.track) && pane.kind === "fixed" && pane.role === "front") ||
      (Boolean(model.returnTrack) && pane.kind === "sliding")
    const spot = nudgePaneLabel(p, pane.label, 9, parts, vertical, pane.id)
    const turn = vertical ? `transform="rotate(-90 ${n(spot.x)} ${n(spot.y)})" data-rotate="-90"` : ""
    parts.push(text(spot.x, spot.y, pane.label, 9, style.accent2, `data-part="panel-label" data-pane="${id}" ${turn}`))
  }
  for (const extra of model.extraLabels) {
    const projectLabel = extra.wing === "right" ? svgR : svgP
    const p = projectLabel(extra.at)
    const away = p.x < sheet.widthMm / 2 ? -1 : 1
    const belowHeader = p.y < 42
    const lines = extra.lines?.length ? extra.lines : [extra.text]
    const half = Math.max(...lines.map((line) => line.length), 1) * 0.78
    const x = Math.min(sheet.widthMm - 12 - half, Math.max(12 + half, p.x + (extra.leader ? away * 14 : 0)))
    const preferred = extra.leader
      ? { x, y: belowHeader ? p.y + 18 : p.y - (extra.dy ?? 14) }
      : { x: p.x, y: belowHeader ? p.y + 12 : p.y - (extra.dy ?? 0) }
    const glass = extra.paneId ? polygonById(parts, extra.paneId) : null
    const placed = placeCaption(preferred, lines, glass, parts)
    const block = blockSize(lines, placed.size)
    let spot = placed.spot
    const left = spot.x - block.w / 2
    const right = spot.x + block.w / 2
    if (left < 11) spot = { x: spot.x + (11 - left), y: spot.y }
    if (right > sheet.widthMm - 11) spot = { x: spot.x - (right - (sheet.widthMm - 11)), y: spot.y }
    const boxOf = (point: P2) => ({ x: point.x - block.w / 2, y: point.y - block.h / 2, w: block.w, h: block.h })
    const crowded = (point: P2) => {
      const box = boxOf(point)
      const svg = parts.join("\n")
      if (graphicHits(svg, box).length) return true
      for (const other of textBoxes(svg)) {
        if (boxesOverlap(box, other, 0.8)) return true
      }
      for (const match of svg.matchAll(/<polygon\b([^>]*data-part="glass"[^>]*)\/>/g)) {
        const points = pointList(/points="([^"]+)"/.exec(match[1])?.[1] ?? "")
        for (let i = 0; i < points.length; i++) {
          const a = points[i]
          const b = points[(i + 1) % points.length]
          if (segmentHitsBox(a.x, a.y, b.x, b.y, box)) return true
        }
      }
      for (const match of parts.join("\n").matchAll(/<line\b([^>]*data-part="leader"[^>]*)\/>/g)) {
        if (segmentHitsBox(attrNum(match[1], "x1"), attrNum(match[1], "y1"), attrNum(match[1], "x2"), attrNum(match[1], "y2"), box)) return true
      }
      return false
    }
    if (crowded(spot)) {
      const tries: P2[] = []
      for (const dx of [0, -22, 22, -40, 40, -12, 12]) {
        for (const dy of [16, 26, 8, -8, 36]) tries.push({ x: spot.x + dx, y: spot.y + dy })
      }
      tries.push({ x: 42, y: 52 }, { x: 168, y: 52 }, { x: 42, y: 78 })
      for (const next of tries) {
        if (next.x - block.w / 2 < 11 || next.x + block.w / 2 > sheet.widthMm - 11) continue
        if (next.y - block.h / 2 < 32) continue
        if (crowded(next)) continue
        spot = next
        break
      }
    }
    const gap = Math.hypot(spot.x - p.x, spot.y - p.y)
    if (extra.leader && gap > block.w * 0.55) {
      const leader = leaderToBox(p, spot, block.w, block.h)
      if (leader) parts.push(leader)
    }
    parts.push(textBlock(spot.x, spot.y, lines, placed.size, style.barDark, extra.paneId
      ? `data-part="handle-label" data-id="${extra.paneId}"`
      : `data-part="label"`))
  }
  if (hasPlan && lift < 70) {
    const bottom = contentBottom(parts.join("\n"))
    if (bottom > planBandTop - 3) return renderSheet(sketch, Math.min(70, lift + Math.max(10, bottom - (planBandTop - 8))))
  }
  const top = hasPlan ? topView(sketch, model, planBandTop) : ""
  if (top) parts.push(top)

  return `<svg xmlns="http://www.w3.org/2000/svg" data-part="sheet" data-layout="${sketch.layout}" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" width="100%" height="100%" font-family="Liberation Sans, Arial, sans-serif">
  <rect width="${sheet.widthMm}" height="${sheet.heightMm}" fill="#ffffff"/>
  <defs>
    <pattern id="hatch" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="2.6" stroke="${style.wallEdge}" stroke-width="0.32"/>
    </pattern>
    <pattern id="frost" width="2.4" height="2.4" patternUnits="userSpaceOnUse">
      <circle cx="0.45" cy="0.5" r="0.16" fill="#CFC6B6"/>
      <circle cx="1.6" cy="1.55" r="0.14" fill="#D9D0C0"/>
    </pattern>
  </defs>
  ${parts.join("\n  ")}
</svg>`
}

function chooseScale(sketch: Sketch, worldW: number, worldH: number, availW: number, availH: number): number {
  const fit = Math.min(availW / Math.max(worldW, 1), availH / Math.max(worldH, 1))
  const given = sketch.sheet?.scale
  if (typeof given === "number" && given > 0 && 1 / given <= fit * 1.001) return 1 / given
  const denom = 1 / fit
  const picked = scaleSeries.find((item) => item >= denom - 0.05)
  const scale = picked ? 1 / picked : fit
  return scale > fit * 1.02 ? fit : scale
}

function raw(p: V3, depthSign: -1 | 1): P2 {
  return {
    x: p.x + depthSign * projection.k * p.y * COS,
    y: p.z + projection.k * p.y * SIN,
  }
}

function collect(model: Model): { p: V3; sign: -1 | 1 }[] {
  const base = model.depthSign
  const pts: { p: V3; sign: -1 | 1 }[] = []
  const push = (p: V3, sign: -1 | 1 = base) => pts.push({ p, sign })
  for (const wall of model.walls) for (const p of wall) push(p)
  for (const wall of model.rightWalls ?? []) for (const p of wall) push(p, 1)
  for (const pane of model.panes) {
    const sign: -1 | 1 = pane.role === "right" ? 1 : base
    push(pane.a, sign)
    push(pane.b, sign)
    push({ ...pane.a, z: model.height }, sign)
    push({ ...pane.b, z: model.height }, sign)
  }
  for (const bar of model.bars) {
    const sign: -1 | 1 = bar.wing === "right" ? 1 : base
    const endSign: -1 | 1 = bar.endWing === "right" ? 1 : sign
    push(bar.a, sign)
    push(bar.b, endSign)
  }
  for (const face of model.wallFaces ?? []) {
    face.points.forEach((point, index) => {
      const far = index === 1 || index === 2
      const wing = far ? (face.farWing ?? face.wing) : face.wing
      push(point, wing === "right" ? 1 : base)
    })
  }
  for (const fit of model.fittings) push(fit.at, fit.wing === "right" ? 1 : base)
  for (const dim of model.dims) {
    const sign: -1 | 1 = dim.wing === "right" ? 1 : base
    push(dim.a, sign)
    push(dim.b, sign)
  }
  if (model.track) {
    push(model.track.a)
    push(model.track.b)
  }
  if (model.trackNear) {
    push(model.trackNear.a)
    push(model.trackNear.b)
  }
  if (model.returnTrack) {
    push(model.returnTrack.a)
    push(model.returnTrack.b)
  }
  if (model.returnTrackNear) {
    push(model.returnTrackNear.a)
    push(model.returnTrackNear.b)
  }
  for (const roller of model.rollers) push(roller)
  return pts
}

function planView(sketch: Sketch): string {
  const left = sketch.trapezoid?.leftAlong ?? 0
  const right = sketch.trapezoid?.rightAlong ?? left
  const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
  const c = Math.cos(Math.PI / 4)
  const world = [
    { x: -left * c, y: left * c },
    { x: 0, y: 0 },
    { x: front, y: 0 },
    { x: front + right * c, y: right * c },
  ]
  const minX = Math.min(...world.map((p) => p.x))
  const maxX = Math.max(...world.map((p) => p.x))
  const minY = Math.min(...world.map((p) => p.y))
  const maxY = Math.max(...world.map((p) => p.y))
  const box = { x: 16, y: 214, w: 64, h: 26 }
  const scale = Math.min(box.w / Math.max(maxX - minX, 1), box.h / Math.max(maxY - minY, 1))
  const ox = box.x + (box.w - (maxX - minX) * scale) / 2 - minX * scale
  const oy = box.y + box.h - (0 - minY) * scale
  const map = (p: { x: number; y: number }) => ({ x: ox + p.x * scale, y: oy - p.y * scale })
  const paper = world.map(map)
  const points = paper.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  const leftDepth = Math.round(left * c)
  const rightDepth = Math.round(right * c)
  return `<g data-part="plan">
    ${text(box.x + box.w / 2, box.y - 3.2, "план", 7, style.muted, `data-role="header"`)}
    <polyline data-part="plan" fill="none" stroke="${style.edge}" stroke-width="0.55" points="${points}"/>
    ${text(paper[0].x - 1, paper[0].y - 2.2, `глубина ${leftDepth}`, 6.2, style.muted, `data-role="header"`)}
    ${text(paper[3].x + 1, paper[3].y - 2.2, `глубина ${rightDepth}`, 6.2, style.muted, `data-role="header"`)}
    ${text(paper[1].x + 4, paper[1].y + 3.4, "135°", 6.4, style.accent2, `data-role="header"`)}
    ${text(paper[2].x - 8, paper[2].y + 3.4, "135°", 6.4, style.accent2, `data-role="header"`)}
  </g>`
}

const planBandTop = 234
const planBandBottom = 286

function contentBottom(markup: string): number {
  let bottom = 0
  for (const match of markup.matchAll(/<text\b([^>]*)>/g)) {
    if (match[1].includes('data-part="plan"')) continue
    const y = Number(/ y="([^"]+)"/.exec(` ${match[1]}`)?.[1])
    const h = Number(/data-box-h="([^"]+)"/.exec(match[1])?.[1] ?? 0)
    if (Number.isFinite(y)) bottom = Math.max(bottom, y + h / 2)
  }
  for (const match of markup.matchAll(/<line\b([^>]*data-part="dim-line"[^>]*)\/>/g)) {
    const y1 = Number(/y1="([^"]+)"/.exec(match[1])?.[1])
    const y2 = Number(/y2="([^"]+)"/.exec(match[1])?.[1])
    if (Number.isFinite(y1)) bottom = Math.max(bottom, y1)
    if (Number.isFinite(y2)) bottom = Math.max(bottom, y2)
  }
  return bottom
}

function topView(sketch: Sketch, model: Model, planTop = 228): string {
  const mode = sketch.bar?.mode
  if (mode !== "wall_90" && mode !== "wall_45" && mode !== "stabilizer") return ""
  const bars = model.bars.filter((bar) => bar.profile === "tube" || bar.profile === "stabilizer")
  if (!bars.length) return ""
  const glass = model.panes.map((pane) => ({ a: { x: pane.a.x, y: pane.a.y }, b: { x: pane.b.x, y: pane.b.y } }))
  const walls = planWalls(sketch)
  const enc = enclosureOf(sketch)
  const cloud = [...enc.polygon]
  const minX = Math.min(...cloud.map((p) => p.x))
  const maxX = Math.max(...cloud.map((p) => p.x))
  const minY = Math.min(...cloud.map((p) => p.y))
  const maxY = Math.max(...cloud.map((p) => p.y))
  const spanX = Math.max(maxX - minX, 1)
  const spanY = Math.max(maxY - minY, 1)
  const band = { x: 12, y: planTop, w: sheet.widthMm - 24, h: planBandBottom - planTop }
  const label = 9
  const padX = 16
  const padY = 12
  const scale = Math.min((band.w - padX * 2) / spanX, (band.h - padY * 2) / spanY)
  const usedW = spanX * scale
  const frame = {
    x: band.x,
    y: band.y,
    w: band.w,
    h: band.h,
  }
  const ox = frame.x + (frame.w - usedW) / 2 - minX * scale
  const oy = frame.y + frame.h - padY + minY * scale
  const map = (p: { x: number; y: number }) => ({ x: ox + p.x * scale, y: oy - p.y * scale })
  const bits: string[] = []
  bits.push(`<rect data-part="plan" data-plan="frame" x="${n(frame.x)}" y="${n(frame.y)}" width="${n(frame.w)}" height="${n(frame.h)}" fill="#FBF9F4" stroke="${style.frameColor}" stroke-width="0.35"/>`)
  const title = mode === "stabilizer" ? "Вид сверху · стабилизатор" : `Вид сверху · ${mode === "wall_90" ? "штанга 90°" : "штанга 45°"}`
  bits.push(text(frame.x + frame.w / 2, frame.y + 5.2, title, label, style.frameColor, `font-weight="700" data-role="header" data-part="plan"`))
  const mid = {
    x: enc.polygon.reduce((sum, p) => sum + p.x, 0) / enc.polygon.length,
    y: enc.polygon.reduce((sum, p) => sum + p.y, 0) / enc.polygon.length,
  }
  for (const wall of walls) {
    const a = map(wall.a)
    const b = map(wall.b)
    const outward = { x: (wall.a.x + wall.b.x) / 2 - mid.x, y: (wall.a.y + wall.b.y) / 2 - mid.y }
    const hatch = offsetBand(a, b, outward, 3.4)
    bits.push(`<polygon data-part="plan" points="${hatch.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="${style.wallFill}" stroke="${style.wallEdge}" stroke-width="0.3"/>`)
    bits.push(`<polygon data-part="plan" points="${hatch.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="url(#hatch)" fill-opacity="0.5" stroke="none"/>`)
  }
  for (const seg of glass) {
    const a = map(seg.a)
    const b = map(seg.b)
    bits.push(`<line data-part="plan" data-plan="glass" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="0.9"/>`)
  }
  const room = enc.polygon.map(map)
  bits.push(`<polygon data-part="plan" data-plan="room" points="${room.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="none" stroke="none"/>`)
  const inside = map(mid)
  for (const bar of bars) {
    const rawA = map({ x: bar.a.x, y: bar.a.y })
    const rawB = map({ x: bar.b.x, y: bar.b.y })
    const width = bar.profile === "stabilizer" ? 1.8 : 2.1
    const drawn = containedStroke(rawA, rawB, width / 2 + 0.2, room)
    bits.push(`<line data-part="plan" data-plan="bar" data-stroke="${n(width)}" data-ax="${n(bar.a.x)}" data-ay="${n(bar.a.y)}" data-bx="${n(bar.b.x)}" data-by="${n(bar.b.y)}" x1="${n(drawn.a.x)}" y1="${n(drawn.a.y)}" x2="${n(drawn.b.x)}" y2="${n(drawn.b.y)}" stroke="#8E99A4" stroke-width="${n(width)}" stroke-linecap="butt"/>`)
    bits.push(`<line data-part="plan" x1="${n(drawn.a.x)}" y1="${n(drawn.a.y)}" x2="${n(drawn.b.x)}" y2="${n(drawn.b.y)}" stroke="#F4F7F9" stroke-width="${n(width * 0.28)}" stroke-linecap="butt"/>`)
  }
  for (const tube of bars.filter((bar) => bar.profile === "tube")) {
    const clip = planClamp(tube, glass, map)
    if (clip) bits.push(clip)
  }
  for (const tube of bars.filter((bar) => bar.profile === "tube" && (mode === "wall_90" || mode === "wall_45"))) {
    const length = Math.round(Math.hypot(tube.b.x - tube.a.x, tube.b.y - tube.a.y))
    const rawA = map({ x: tube.a.x, y: tube.a.y })
    const rawB = map({ x: tube.b.x, y: tube.b.y })
    const drawn = shrinkInside(rawA, rawB, 1.2, room)
    const toward = inwardPaper(drawn.a, drawn.b, inside)
    const gap = 4.6
    const da = { x: drawn.a.x + toward.x * gap, y: drawn.a.y + toward.y * gap }
    const db = { x: drawn.b.x + toward.x * gap, y: drawn.b.y + toward.y * gap }
    const dir = unit({ x: db.x - da.x, y: db.y - da.y })
    const span = Math.hypot(db.x - da.x, db.y - da.y)
    const inset = Math.min(2.2, span * 0.16)
    const tipA = { x: da.x + dir.x * inset, y: da.y + dir.y * inset }
    const tipB = { x: db.x - dir.x * inset, y: db.y - dir.y * inset }
    const midLine = { x: (tipA.x + tipB.x) / 2, y: (tipA.y + tipB.y) / 2 }
    bits.push(`<line data-part="plan" data-plan="length" x1="${n(tipA.x)}" y1="${n(tipA.y)}" x2="${n(tipB.x)}" y2="${n(tipB.y)}" stroke="${style.dim}" stroke-width="0.28"/>`)
    bits.push(`<line data-part="plan" data-plan="ext" x1="${n(drawn.a.x)}" y1="${n(drawn.a.y)}" x2="${n(da.x)}" y2="${n(da.y)}" stroke="${style.dim}" stroke-width="0.18"/>`)
    bits.push(`<line data-part="plan" data-plan="ext" x1="${n(drawn.b.x)}" y1="${n(drawn.b.y)}" x2="${n(db.x)}" y2="${n(db.y)}" stroke="${style.dim}" stroke-width="0.18"/>`)
    bits.push(arrowHead(tipA, { x: -dir.x, y: -dir.y }, style.dim, 0.62, String(length)))
    bits.push(arrowHead(tipB, dir, style.dim, 0.62, String(length)))
    const lifts = [5.2, 7.4, 3.4, 9.2]
    const slides = [8, -8, 4, -4, 0]
    let numberAt = { x: midLine.x + toward.x * lifts[0], y: midLine.y + toward.y * lifts[0] }
    for (const lift of lifts) {
      let found = false
      for (const slide of slides) {
        const spot = { x: midLine.x + toward.x * lift + dir.x * slide, y: midLine.y + toward.y * lift + dir.y * slide }
        if (planSpotFree(spot, String(length), label, bits, frame)) {
          numberAt = spot
          found = true
          break
        }
      }
      if (found) break
    }
    const plate = textSize(String(length), label)
    bits.push(`<rect data-part="plan" data-plan="plate" x="${n(numberAt.x - plate.w / 2 - 0.5)}" y="${n(numberAt.y - plate.h / 2 - 0.3)}" width="${n(plate.w + 1)}" height="${n(plate.h + 0.6)}" fill="#FBF9F4"/>`)
    bits.push(text(numberAt.x, numberAt.y, String(length), label, style.dim, `data-role="header" data-part="plan"`))
    const glassEnd = Math.hypot(tube.a.y, tube.a.x) < Math.hypot(tube.b.y, tube.b.x) ? drawn.a : drawn.b
    const origin = mode === "wall_90" ? glassEnd : drawn.b
    const from = mapDir(mode === "wall_90"
      ? unit({ x: -(tube.b.y - tube.a.y), y: tube.b.x - tube.a.x })
      : wallDirection(tube, walls))
    const to = mapDir(mode === "wall_90"
      ? unit({ x: tube.b.x - tube.a.x, y: tube.b.y - tube.a.y })
      : unit({ x: tube.a.x - tube.b.x, y: tube.a.y - tube.b.y }))
    bits.push(`<path data-part="plan" d="${arcPath(origin, from, to, 5)}" fill="none" stroke="${style.frameColor}" stroke-width="0.32"/>`)
    const angleLabel = mode === "wall_90" ? "90°" : "45°"
    const into = unit({ x: inside.x - origin.x, y: inside.y - origin.y })
    const aside = { x: -into.y, y: into.x }
    let angleAt: P2 | null = null
    for (const dist of [13, 16, 10, 19]) {
      for (const side of [0, 4, -4, 7, -7]) {
        const spot = { x: origin.x + into.x * dist + aside.x * side, y: origin.y + into.y * dist + aside.y * side }
        if (!pointInRing(spot, room, -1) || !planSpotFree(spot, angleLabel, label, bits, frame)) continue
        angleAt = spot
        break
      }
      if (angleAt) break
    }
    if (angleAt) bits.push(text(angleAt.x, angleAt.y, angleLabel, label, style.frameColor, `data-role="header" data-part="plan"`))
  }
  const back = walls.reduce((best, wall) => {
    const y = (wall.a.y + wall.b.y) / 2
    return y > best.y ? { wall, y } : best
  }, { wall: walls[0], y: -Infinity })
  if (back.wall) {
    const a = map(back.wall.a)
    const b = map(back.wall.b)
    const out = outwardPaper(a, b, inside)
    const spots = [0.5, 0.24, 0.76, 0.1, 0.9].map((t) => {
      const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      return { at, spot: { x: at.x + out.x * 8.4, y: at.y + out.y * 8.4 } }
    })
    const wallMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    for (const end of [a, b]) {
      const away = unit({ x: end.x - wallMid.x, y: end.y - wallMid.y })
      for (const reach of [12, 16]) {
        spots.push({
          at: end,
          spot: { x: end.x + away.x * reach + out.x * 1.6, y: end.y + away.y * reach + out.y * 1.6 },
        })
      }
    }
    const chosen = spots.find((item) => planSpotFree(item.spot, "стена", label, bits, frame)) ?? spots[spots.length - 1]
    bits.push(`<line data-part="plan" data-plan="leader" x1="${n(chosen.at.x)}" y1="${n(chosen.at.y)}" x2="${n(chosen.at.x + (chosen.spot.x - chosen.at.x) * 0.42)}" y2="${n(chosen.at.y + (chosen.spot.y - chosen.at.y) * 0.42)}" stroke="${style.muted}" stroke-width="0.2"/>`)
    bits.push(text(chosen.spot.x, chosen.spot.y, "стена", label, style.muted, `data-role="header" data-part="plan"`))
  }
  const glassLabel = { x: frame.x + frame.w / 2, y: frame.y + frame.h - 4.2 }
  bits.push(text(glassLabel.x, glassLabel.y, "стекло", label, style.frameColor, `data-role="header" data-part="plan"`))
  const innerShifts = [0, -6, 6, -10, 10, -4, 4]
  let inner = inside
  let placedInner = false
  for (const dx of innerShifts) {
    for (const dy of [0, -4, 4, -8, 8]) {
      const spot = { x: inside.x + dx, y: inside.y + dy }
      if (!pointInRing(spot, room, -1.2)) continue
      if (planSpotFree(spot, "внутри", label, bits, frame)) {
        inner = spot
        placedInner = true
        break
      }
    }
    if (placedInner) break
  }
  bits.push(text(inner.x, inner.y, "внутри", label, style.muted, `data-role="header" data-part="plan"`))
  return `<g data-part="plan">${bits.join("")}</g>`
}

function planSpotFree(spot: P2, value: string, sizePt: number, markup: string[], frame: { x: number; y: number; w: number; h: number }): boolean {
  const plate = textSize(value, sizePt)
  const box = { x: spot.x - plate.w / 2, y: spot.y - plate.h / 2, w: plate.w, h: plate.h }
  if (box.x < frame.x + 1.2 || box.y < frame.y + 1.4 || box.x + box.w > frame.x + frame.w - 1.2 || box.y + box.h > frame.y + frame.h - 1.2) return false
  const svg = markup.join("\n")
  if (graphicHits(svg, box).length) return false
  for (const match of svg.matchAll(/<line\b([^>]*)\/>/g)) {
    const stroke = Number(/data-stroke="([^"]+)"/.exec(match[1])?.[1] ?? "0.4")
    const pad = Math.max(0.45, stroke / 2 + 0.35)
    const grown = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
    if (segmentHitsBox(attrNum(match[1], "x1"), attrNum(match[1], "y1"), attrNum(match[1], "x2"), attrNum(match[1], "y2"), grown)) return false
  }
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    const points = pointList(/points="([^"]+)"/.exec(match[1])?.[1] ?? "")
    const filled = /fill="(?!none)/.test(match[1])
    const arrow = match[1].includes('data-part="arrow"')
    const pad = arrow ? 1.8 : 0
    const grown = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
    if (filled && points.length > 2 && pointInPoly(spot.x, spot.y, points)) return false
    for (let i = 0; i < points.length; i++) {
      const a = points[i]
      const b = points[(i + 1) % points.length]
      if (segmentHitsBox(a.x, a.y, b.x, b.y, grown)) return false
    }
  }
  for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const w = attrNum(match[1], "data-box-w")
    const h = attrNum(match[1], "data-box-h")
    const other = { x: attrNum(match[1], "x") - w / 2, y: attrNum(match[1], "y") - h / 2, w, h }
    if (boxesOverlap(box, other, 0.6)) return false
  }
  return true
}

function planWalls(sketch: Sketch): { a: { x: number; y: number }; b: { x: number; y: number } }[] {
  if (sketch.layout === "U") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const left = sketch.return?.panels[0]?.width ?? 0
    const right = sketch.right?.panels[0]?.width ?? left
    return [{ a: { x: 0, y: left }, b: { x: front, y: right } }]
  }
  if (sketch.layout === "L" || sketch.layout === "corner_slide") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const depth = sketch.return?.panels[0]?.width ?? 0
    const left = (sketch.return_side ?? "left") === "left"
    const stub = Math.min(front, depth) * 0.42
    return left
      ? [{ a: { x: 0, y: depth }, b: { x: stub, y: depth } }, { a: { x: front, y: 0 }, b: { x: front, y: depth * 0.5 } }]
      : [{ a: { x: front, y: depth }, b: { x: front - stub, y: depth } }, { a: { x: 0, y: 0 }, b: { x: 0, y: depth * 0.5 } }]
  }
  return enclosureOf(sketch).walls
}

function wallDirection(bar: { a: V3; b: V3; angle?: 90 | 45 }, walls: { a: { x: number; y: number }; b: { x: number; y: number } }[]): { x: number; y: number } {
  const ux = bar.b.x - bar.a.x
  const uy = bar.b.y - bar.a.y
  const len = Math.hypot(ux, uy) || 1
  const dir = { x: ux / len, y: uy / len }
  if (bar.angle !== 45) return { x: -dir.y, y: dir.x }
  const c = Math.SQRT1_2
  const left = { x: dir.x * c - dir.y * c, y: dir.x * c + dir.y * c }
  const right = { x: dir.x * c + dir.y * c, y: -dir.x * c + dir.y * c }
  const score = (d: { x: number; y: number }) => Math.max(0, ...walls.map((wall) => {
    const wx = wall.b.x - wall.a.x
    const wy = wall.b.y - wall.a.y
    const wl = Math.hypot(wx, wy) || 1
    return Math.abs(d.x * wx + d.y * wy) / wl
  }))
  return score(left) >= score(right) ? left : right
}

function offsetBand(a: P2, b: P2, outward: { x: number; y: number }, width: number): P2[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  let nx = -dy / len
  let ny = dx / len
  if (nx * outward.x + ny * outward.y < 0) {
    nx = -nx
    ny = -ny
  }
  return [
    a,
    b,
    { x: b.x + nx * width, y: b.y + ny * width },
    { x: a.x + nx * width, y: a.y + ny * width },
  ]
}

function containedStroke(a: P2, b: P2, half: number, room: P2[]): { a: P2; b: P2 } {
  const dir = unit({ x: b.x - a.x, y: b.y - a.y })
  const normal = { x: -dir.y, y: dir.x }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const side = (sign: number) => ({ x: mid.x + normal.x * sign * (half + 0.4), y: mid.y + normal.y * sign * (half + 0.4) })
  const leftIn = pointInRing(side(1), room, 0)
  const rightIn = pointInRing(side(-1), room, 0)
  const shifted = leftIn && rightIn
    ? { a, b }
    : {
        a: add(a, normal, (leftIn ? 1 : -1) * half),
        b: add(b, normal, (leftIn ? 1 : -1) * half),
      }
  return shrinkInside(shifted.a, shifted.b, half, room)
}

function shrinkInside(a: P2, b: P2, half: number, room: P2[]): { a: P2; b: P2 } {
  const dir = unit({ x: b.x - a.x, y: b.y - a.y })
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  const normal = { x: -dir.y, y: dir.x }
  const fits = (t0: number, t1: number) => {
    const p0 = { x: a.x + dir.x * len * t0, y: a.y + dir.y * len * t0 }
    const p1 = { x: a.x + dir.x * len * t1, y: a.y + dir.y * len * t1 }
    const samples = [p0, p1, add(p0, normal, half), add(p0, normal, -half), add(p1, normal, half), add(p1, normal, -half)]
    return samples.every((point) => pointInRing(point, room, 0.05))
  }
  let t0 = 0
  let t1 = 1
  if (!fits(t0, t1)) {
    for (let step = 0; step < 24 && !fits(t0, t1); step++) {
      t0 += 0.012
      t1 -= 0.012
    }
  }
  return {
    a: { x: a.x + dir.x * len * t0, y: a.y + dir.y * len * t0 },
    b: { x: a.x + dir.x * len * t1, y: a.y + dir.y * len * t1 },
  }
}

function add(p: P2, dir: { x: number; y: number }, dist: number): P2 {
  return { x: p.x + dir.x * dist, y: p.y + dir.y * dist }
}

function pointInRing(point: P2, poly: P2[], eps: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2))
    if (Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)) <= eps) return true
  }
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const cross = (a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x
    if (cross) inside = !inside
  }
  return inside
}

function outwardPaper(a: P2, b: P2, inside: P2): { x: number; y: number } {
  const into = inwardPaper(a, b, inside)
  return { x: -into.x, y: -into.y }
}

function inwardPaper(a: P2, b: P2, inside: P2): { x: number; y: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  let x = -dy / len
  let y = dx / len
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  if ((inside.x - mx) * x + (inside.y - my) * y < 0) {
    x = -x
    y = -y
  }
  return { x, y }
}

function unit(v: { x: number; y: number }): { x: number; y: number } {
  const len = Math.hypot(v.x, v.y) || 1
  return { x: v.x / len, y: v.y / len }
}

function mapDir(v: { x: number; y: number }): { x: number; y: number } {
  return unit({ x: v.x, y: -v.y })
}

function arcPath(origin: P2, from: { x: number; y: number }, to: { x: number; y: number }, radius: number): string {
  const a = { x: origin.x + from.x * radius, y: origin.y + from.y * radius }
  const b = { x: origin.x + to.x * radius, y: origin.y + to.y * radius }
  const cross = from.x * to.y - from.y * to.x
  const sweep = cross > 0 ? 1 : 0
  return `M ${n(a.x)} ${n(a.y)} A ${n(radius)} ${n(radius)} 0 0 ${sweep} ${n(b.x)} ${n(b.y)}`
}

function frame(): string {
  const i = style.frameInsetMm
  return `<rect x="${i}" y="${i}" width="${sheet.widthMm - i * 2}" height="${sheet.heightMm - i * 2}" fill="none" stroke="${style.frameColor}" stroke-width="${style.frameStroke}"/>`
}

function header(sketch: Sketch): string {
  const front = sketch.front.panels.reduce((s, p) => s + p.width, 0)
  const depth = sketch.return?.panels[0]?.width
  let title = "Glass Art   ·   Душевая перегородка"
  if (sketch.layout === "L") title += ` Г-образная 90°   ·   ${front}×${depth}×${sketch.height}`
  else if (sketch.layout === "walkin") title += ` Walk-in   ·   ${sketch.front.panels[0]?.width ?? 0}×${sketch.height}`
  else if (sketch.layout === "corner_slide") {
    const glass = cornerGlasses(sketch)
    title += ` Раздвижная Г-образная   ·   ${glass.frontSpan}×${glass.sideSpan}×${sketch.height}`
  }
  else if (sketch.layout === "niche") title += ` Прямая распашная   ·   ${front}×${sketch.height}`
  else if (sketch.layout === "U") title += ` П-образная   ·   ${front}×${depth ?? 0}×${sketch.right?.panels[0]?.width ?? depth ?? 0}×${sketch.height}`
  else if (sketch.layout === "trapezoid") title += ` Трапеция   ·   ${sketch.trapezoid?.leftAlong ?? 0}×${sketch.trapezoid?.rightAlong ?? 0}×${front}×${sketch.height}`
  else title += ` Раздвижная в линию   ·   ${slidingOverall(sketch) ?? 0}×${sketch.height}`
  const sub = `Фронтальная косоугольная (кабинетная) проекция   ·   сокращение глубины 1:2   ·   размеры по стеклу, мм   ·   принято: стекло ${sketch.glass.thickness} мм`
  const mode = sketch.bar?.mode ?? (sketch.layout === "walkin" ? "wall_90" : sketch.layout === "L" ? "along_180" : "none")
  const onEdge = mode === "wall_90" || mode === "wall_45" || mode === "along_180"
  const fastening = onEdge
    ? text(sheet.widthMm / 2, 25.4, "штанга на коннекторе на верхнюю кромку", 6.4, style.muted, `data-role="header"`)
    : ""
  return `${text(sheet.widthMm / 2, 13.2, title, style.titlePt, style.frameColor, `font-weight="700" data-role="header"`)}
  ${text(sheet.widthMm / 2, 18.4, sub, style.subtitlePt, style.muted, `data-role="header"`)}
  <line data-part="header-rule" x1="12" y1="21.6" x2="${sheet.widthMm - 12}" y2="21.6" stroke="${style.frameColor}" stroke-width="${style.ruleStroke}"/>
  ${fastening}`
}

/** Край двери, который уходит под глухое в зоне нахлёста. */
function hiddenDoorEdges(model: Model): { a: V3; b: V3 }[] {
  const edges: { a: V3; b: V3 }[] = []
  const height = model.height
  const fixedOf = (role: "front" | "return" | "right") => model.panes.filter((pane) => pane.kind === "fixed" && pane.role === role)
  for (const door of model.panes.filter((pane) => pane.kind === "sliding")) {
    for (const fixed of fixedOf(door.role)) {
      if (door.role === "front") {
        const y = door.a.y
        for (const x of [door.a.x, door.b.x]) {
          if (x > fixed.a.x + 1 && x < fixed.b.x - 1) edges.push({ a: { x, y, z: 0 }, b: { x, y, z: height } })
        }
        const x0 = Math.max(door.a.x, fixed.a.x)
        const x1 = Math.min(door.b.x, fixed.b.x)
        if (x1 - x0 > 1) edges.push({ a: { x: x0, y, z: height }, b: { x: x1, y, z: height } })
      } else {
        const x = door.a.x
        for (const y of [door.a.y, door.b.y]) {
          if (y > fixed.a.y + 1 && y < fixed.b.y - 1) edges.push({ a: { x, y, z: 0 }, b: { x, y, z: height } })
        }
        const y0 = Math.max(door.a.y, fixed.a.y)
        const y1 = Math.min(door.b.y, fixed.b.y)
        if (y1 - y0 > 1) edges.push({ a: { x, y: y0, z: height }, b: { x, y: y1, z: height } })
      }
    }
  }
  return edges
}

function paperSpan(v: P2, min: number): P2 {
  const len = Math.hypot(v.x, v.y) || 1
  return { x: v.x / len * Math.max(len, min), y: v.y / len * Math.max(len, min) }
}

function edgeClamp(at: V3, wing: "right" | undefined, project: (v: V3, wing?: "right") => P2, glassTop: number, metal: Metal): string {
  const edge = project({ x: at.x, y: at.y, z: glassTop }, wing)
  const foot = project({ x: at.x, y: at.y, z: glassTop - style.edgeGripMm }, wing)
  const crownZ = Math.max(at.z, glassTop) + style.tubeAboveMm
  const crown = project({ x: at.x, y: at.y, z: crownZ }, wing)
  const along = Math.abs(at.y) < 12 ? { x: 9, y: 0 } : { x: 0, y: 9 }
  const side = project({ x: at.x + along.x, y: at.y + along.y, z: glassTop }, wing)
  const across = paperSpan({ x: side.x - edge.x, y: side.y - edge.y }, 2.3)
  const down = paperSpan({ x: foot.x - edge.x, y: foot.y - edge.y }, 5.4)
  const up = paperSpan({ x: crown.x - edge.x, y: crown.y - edge.y }, 4.2)
  const normal = Math.abs(at.y) < 12 ? { x: 0, y: style.thicknessVisualMm * 0.7 } : { x: style.thicknessVisualMm * 0.7, y: 0 }
  const far = project({ x: at.x + normal.x, y: at.y + normal.y, z: glassTop }, wing)
  const shift = paperSpan({ x: far.x - edge.x, y: far.y - edge.y }, 1.5)
  const farEdge = { x: edge.x + shift.x, y: edge.y + shift.y }
  const saddle = uClip(edge, down, across, up, metal, 0.85)
  const back = uClip(farEdge, down, across, up, metal, 0.6)
  return `${back}${saddle}`
}

function uClip(edge: P2, down: P2, across: P2, up: P2, metal: Metal, weight: number): string {
  const left = { x: edge.x - across.x, y: edge.y - across.y }
  const right = { x: edge.x + across.x, y: edge.y + across.y }
  const topL = { x: left.x + up.x, y: left.y + up.y }
  const topR = { x: right.x + up.x, y: right.y + up.y }
  const footL = { x: left.x + down.x, y: left.y + down.y }
  const footR = { x: right.x + down.x, y: right.y + down.y }
  const pts = [footL, topL, topR, footR].map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  return `<polyline data-part="clamp" fill="none" stroke="${metal.stroke}" stroke-width="${n(weight)}" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`
}

function planClamp(tube: { a: V3; b: V3 }, glass: { a: { x: number; y: number }; b: { x: number; y: number } }[], map: (p: { x: number; y: number }) => P2): string {
  let best = tube.a
  let bestD = Infinity
  let dir = { x: 1, y: 0 }
  for (const end of [tube.a, tube.b]) {
    for (const seg of glass) {
      const dx = seg.b.x - seg.a.x
      const dy = seg.b.y - seg.a.y
      const len2 = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((end.x - seg.a.x) * dx + (end.y - seg.a.y) * dy) / len2))
      const d = Math.hypot(end.x - (seg.a.x + dx * t), end.y - (seg.a.y + dy * t))
      if (d < bestD) {
        bestD = d
        best = end
        dir = { x: dx, y: dy }
      }
    }
  }
  if (bestD > 40) return ""
  const p = map(best)
  const p2 = map({ x: best.x + dir.x, y: best.y + dir.y })
  const along = unit({ x: p2.x - p.x, y: p2.y - p.y })
  const nrm = { x: -along.y, y: along.x }
  const hw = 1.55
  const hh = 1.45
  const corner = (sx: number, sy: number) => `${n(p.x + along.x * hw * sx + nrm.x * hh * sy)},${n(p.y + along.y * hw * sx + nrm.y * hh * sy)}`
  return `<polygon data-part="plan" data-plan="clamp" points="${corner(1, 1)} ${corner(-1, 1)} ${corner(-1, -1)} ${corner(1, -1)}" fill="#8E99A4" stroke="#5C6770" stroke-width="0.25"/>`
}

function paneId(pane: Model["panes"][number], index: number): string {
  return `${pane.role}-${pane.kind}-${index}`
}

function paneFaces(pane: Model["panes"][number], model: Model, svgP: (v: V3) => P2, isReturn: boolean, index: number, tone: GlassTone, depthSign: -1 | 1 = model.depthSign): string {
  const h = model.height
  const t = style.thicknessVisualMm
  const face = [pane.a, pane.b, { ...pane.b, z: h }, { ...pane.a, z: h }].map(svgP)
  const fill = pane.kind === "door" || pane.kind === "sliding" ? tone.door : tone.fill
  const stroke = pane.kind === "sliding" ? 0.62 : pane.kind === "fixed" && isReturn ? 0.3 : style.doorStroke
  const through = model.track ? ` fill-opacity="0.58"` : ""
  const bits = [poly(face, fill, style.edge, stroke, `data-part="glass" data-kind="${pane.kind}" data-pane="${paneId(pane, index)}" data-id="${pane.id}"${through}`)]
  if (tone.frosted) bits.push(poly(face, "url(#frost)", "none", 0, `data-part="frost"`))
  if (isReturn) {
    const sign = depthSign
    const far = pane.b
    const edge = [
      far,
      { x: far.x + sign * t, y: far.y, z: 0 },
      { x: far.x + sign * t, y: far.y, z: h },
      { ...far, z: h },
    ].map(svgP)
    const top = [
      { ...pane.a, z: h },
      { ...pane.b, z: h },
      { x: pane.b.x + sign * t, y: pane.b.y, z: h },
      { x: pane.a.x + sign * t, y: pane.a.y, z: h },
    ].map(svgP)
    bits.push(poly(edge, tone.edge, style.edge, 0.28))
    bits.push(poly(top, tone.top, style.edge, 0.28))
  }
  return bits.join("\n")
}

function profileStrip(a: P2, b: P2, fill: string, stroke: string): string {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = (-dy / len) * 3.2
  const ny = (dx / len) * 3.2
  const pts = [
    { x: a.x - nx * 0.15, y: a.y - ny * 0.15 },
    { x: b.x - nx * 0.15, y: b.y - ny * 0.15 },
    { x: b.x + nx, y: b.y + ny },
    { x: a.x + nx, y: a.y + ny },
  ]
  return poly(pts, fill, stroke, 0.25, `data-part="profile"`)
}

function angleGlyph(glass: P2, wall: P2, kind: 90 | 45): string {
  const bar = unit2(wall, glass)
  const side = bar.x >= 0 ? 1 : -1
  const s = 3.1
  if (kind === 90) {
    const x0 = glass.x - side * 1.4
    const y0 = glass.y - 0.55
    const x1 = x0 - side * s
    const y1 = y0 - s
    return `<polyline data-part="angle-mark" fill="none" stroke="#1A1A1A" stroke-width="0.32" points="${n(x1)},${n(y0)} ${n(x0)},${n(y0)} ${n(x0)},${n(y1)}"/>`
  }
  const radius = 7.4
  const start = { x: glass.x - side * radius, y: glass.y - 0.15 }
  const end = { x: glass.x + bar.x * radius, y: glass.y + bar.y * radius }
  const sweep = bar.y < 0 ? (side > 0 ? 1 : 0) : (side > 0 ? 0 : 1)
  const label = { x: glass.x - side * (radius + 2.2), y: glass.y - radius - 0.6 }
  return `<path data-part="angle-mark" d="M ${n(start.x)} ${n(start.y)} A ${n(radius)} ${n(radius)} 0 0 ${sweep} ${n(end.x)} ${n(end.y)}" fill="none" stroke="#1A1A1A" stroke-width="0.28"/>
  <text x="${n(label.x)}" y="${n(label.y)}" font-size="2.3" fill="#1A1A1A" text-anchor="middle" dominant-baseline="middle" data-part="angle-mark">45°</text>`
}

function depthFaceMark(pts: P2[]): string {
  const points = pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  return `<polygon points="${points}" fill="#E4E4E4" stroke="#8A8A8A" stroke-width="0.28" data-part="wall-face"/>
  <polygon points="${points}" fill="url(#hatch)" fill-opacity="0.22" stroke="none"/>`
}

function hatch(pts: P2[]): string {
  const points = pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  return `<polygon points="${points}" fill="${style.wallFill}" stroke="${style.wallEdge}" stroke-width="${style.wallStroke}" data-part="wall"/>
  <polygon points="${points}" fill="url(#hatch)" stroke="none"/>`
}

function channel(a: P2, b: P2, part: string, fill: string, stroke: string): string {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  let ox = (-dy / len) * 2.4
  let oy = (dx / len) * 2.4
  if (oy < 0) {
    ox = -ox
    oy = -oy
  }
  const c = { x: a.x + ox, y: a.y + oy }
  const d = { x: b.x + ox, y: b.y + oy }
  return `<line data-part="${part}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${fill}" stroke-width="1.3"/>
  <line data-part="finish-edge" x1="${n(c.x)}" y1="${n(c.y)}" x2="${n(d.x)}" y2="${n(d.y)}" stroke="${stroke}" stroke-width="0.7"/>
  <line data-part="finish-edge" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(c.x)}" y2="${n(c.y)}" stroke="${stroke}" stroke-width="0.7"/>
  <line data-part="finish-edge" x1="${n(b.x)}" y1="${n(b.y)}" x2="${n(d.x)}" y2="${n(d.y)}" stroke="${stroke}" stroke-width="0.7"/>`
}

function trackBands(model: Model): { far: { a: V3; b: V3 }; near: { a: V3; b: V3 } }[] {
  const bands = []
  if (model.track && model.trackNear) bands.push({ far: model.track, near: model.trackNear })
  if (model.returnTrack && model.returnTrackNear) bands.push({ far: model.returnTrack, near: model.returnTrackNear })
  return bands
}

function dimension(aSvg: P2, bSvg: P2, label: string, offset: number, along = 0.5, avoid: P2[] = [], occupied: string[] = [], clearRadius = 0, knobAt?: P2, shelf = false, beside?: "down"): string {
  const up = (p: P2): P2 => ({ x: p.x, y: sheet.heightMm - p.y })
  const down = (p: P2): P2 => ({ x: p.x, y: sheet.heightMm - p.y })
  const a = up(aSvg)
  const b = up(bSvg)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  let useOffset = offset
  if (avoid.length) {
    const distTo = (off: number) => {
      const mx = (a.x + b.x) / 2 + nx * off
      const my = (a.y + b.y) / 2 + ny * off
      const paper = down({ x: mx, y: my })
      return Math.min(...avoid.map((p) => Math.hypot(paper.x - p.x, paper.y - p.y)))
    }
    useOffset = distTo(-Math.abs(offset)) > distTo(Math.abs(offset)) ? -Math.abs(offset) : Math.abs(offset)
  }
  const shift = (p: P2, k: number): P2 => down({ x: p.x + nx * k, y: p.y + ny * k })
  const a2 = shift(a, useOffset)
  const b2 = shift(b, useOffset)
  const sign = useOffset >= 0 ? 1 : -1
  const a1 = shift(a, sign * 0.7)
  const b1 = shift(b, sign * (clearRadius > 0 ? clearRadius + 0.8 : 0.7))
  const a3 = shift(a, useOffset + sign * 1.4)
  const b3 = shift(b, useOffset + sign * 1.4)
  const witness = clearRadius > 0 ? ` stroke-dasharray="1.15 0.75"` : ""
  const sizePt = label.length > 3 ? 8.4 : 9
  const fontMm = sizePt * 0.3528
  const textW = Math.max(label.length, 1) * fontMm * 0.62
  const textH = fontMm * 1.35
  const halfGap = Math.hypot(textW, textH) / 2 + 1.6
  const span = Math.hypot(b2.x - a2.x, b2.y - a2.y) || 1
  const dirx = (b2.x - a2.x) / span
  const diry = (b2.y - a2.y) / span
  let t = Math.min(0.86, Math.max(0.14, along))
  const onInk = (tt: number) => {
    const px = a2.x + (b2.x - a2.x) * tt
    const py = a2.y + (b2.y - a2.y) * tt
    return graphicHits(occupied.join("\n"), { x: px - textW / 2, y: py - textH / 2, w: textW, h: textH }).length > 0
  }
  if (onInk(t)) {
    for (const alt of [0.22, 0.78, 0.16, 0.84, 0.3, 0.7]) {
      if (!onInk(alt)) {
        t = alt
        break
      }
    }
  }
  const mid = { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }
  if (!shelf && span < 2.15 * 2 + 2.2) {
    return crampedDim(aSvg, bSvg, label, occupied)
  }
  if (!shelf && span < textW + 6) {
    const snx = nx
    const sny = -ny
    const kept = retreatFromWalls(a2.x, a2.y, b2.x, b2.y, occupied.join("\n"))
    const spanX = kept.x2 - kept.x1
    const spanY = kept.y2 - kept.y1
    const keptLen = Math.hypot(spanX, spanY) || 1
    const kx = spanX / keptLen
    const ky = spanY / keptLen
    const inset = Math.min(1.1, keptLen * 0.18)
    const tipA = { x: kept.x1 + kx * inset, y: kept.y1 + ky * inset }
    const tipB = { x: kept.x2 - kx * inset, y: kept.y2 - ky * inset }
    const plate = textSize(label, sizePt)
    const own = [
      `<line data-part="dim-ext" x1="${n(a1.x)}" y1="${n(a1.y)}" x2="${n(a3.x)}" y2="${n(a3.y)}"/>`,
      `<line data-part="dim-ext" x1="${n(b1.x)}" y1="${n(b1.y)}" x2="${n(b3.x)}" y2="${n(b3.y)}"/>`,
      `<line data-part="dim-line" x1="${n(kept.x1)}" y1="${n(kept.y1)}" x2="${n(kept.x2)}" y2="${n(kept.y2)}"/>`,
      arrowHead(tipA, { x: -kx, y: -ky }, style.dim),
      arrowHead(tipB, { x: kx, y: ky }, style.dim),
    ]
    const side = beside === "down"
      ? { x: (a2.x + b2.x) / 2, y: Math.max(a2.y, b2.y) + plate.h / 2 + 2 }
      : clearCallout(mid, dirx, diry, snx, sny, plate, [...occupied, ...own])
    return `<g data-part="dim" data-value="${label}">
    <line data-part="dim-ext" data-dim-value="${label}" x1="${n(a1.x)}" y1="${n(a1.y)}" x2="${n(a3.x)}" y2="${n(a3.y)}" stroke="${style.dim}" stroke-width="0.13"/>
    <line data-part="dim-ext" data-dim-value="${label}" x1="${n(b1.x)}" y1="${n(b1.y)}" x2="${n(b3.x)}" y2="${n(b3.y)}" stroke="${style.dim}" stroke-width="0.13"/>
    <line data-part="dim-line" data-dim-value="${label}" x1="${n(kept.x1)}" y1="${n(kept.y1)}" x2="${n(kept.x2)}" y2="${n(kept.y2)}" stroke="${style.dim}" stroke-width="0.18"/>
    ${arrowHead(tipA, { x: -kx, y: -ky }, style.dim, 1, label)}
    ${arrowHead(tipB, { x: kx, y: ky }, style.dim, 1, label)}
    <rect data-part="dim-back" x="${n(side.x - plate.w / 2 - 0.9)}" y="${n(side.y - plate.h / 2 - 0.6)}" width="${n(plate.w + 1.8)}" height="${n(plate.h + 1.2)}" fill="#ffffff"/>
    ${text(side.x, side.y, label, sizePt, style.dim)}
  </g>`
  }
  const leader = knobAt ? knobLeader(knobAt, b2, label) : ""
  const gap1 = { x: mid.x - dirx * halfGap, y: mid.y - diry * halfGap }
  const gap2 = { x: mid.x + dirx * halfGap, y: mid.y + diry * halfGap }
  const dimLine = (p: P2, q: P2) =>
    `<line data-part="dim-line" data-dim-value="${label}" x1="${n(p.x)}" y1="${n(p.y)}" x2="${n(q.x)}" y2="${n(q.y)}" stroke="${style.dim}" stroke-width="0.18"/>`
  return `<g data-part="dim" data-value="${label}">
    <line data-part="dim-ext" data-dim-value="${label}" x1="${n(a1.x)}" y1="${n(a1.y)}" x2="${n(a3.x)}" y2="${n(a3.y)}" stroke="${style.dim}" stroke-width="0.13"/>
    <line data-part="dim-ext" data-dim-value="${label}" x1="${n(b1.x)}" y1="${n(b1.y)}" x2="${n(b3.x)}" y2="${n(b3.y)}" stroke="${style.dim}" stroke-width="0.13"${witness}/>
    ${leader}
    ${dimLine(a2, gap1)}
    ${dimLine(gap2, b2)}
    ${arrowHead(a2, { x: -dirx, y: -diry }, style.dim, 1, label)}
    ${arrowHead(b2, { x: dirx, y: diry }, style.dim, 1, label)}
    <rect data-part="dim-back" x="${n(mid.x - textW / 2 - 0.4)}" y="${n(mid.y - fontMm * 0.72)}" width="${n(textW + 0.8)}" height="${n(fontMm * 1.44)}" fill="#ffffff"/>
    ${text(mid.x, mid.y, label, sizePt, style.dim)}
  </g>`
}

function clearCallout(mid: P2, dirx: number, diry: number, snx: number, sny: number, plate: { w: number; h: number }, markup: string[]): P2 {
  let best = { x: mid.x + snx * 12, y: mid.y + sny * 12 }
  let bestScore = Number.POSITIVE_INFINITY
  for (const lift of [plate.h / 2 + 6, plate.h / 2 + 10, plate.h / 2 + 14, plate.h / 2 + 18]) {
    for (const sign of [1, -1]) {
      for (const along of [0, 5, -5, 9, -9]) {
        const spot = { x: mid.x + dirx * along + snx * lift * sign, y: mid.y + diry * along + sny * lift * sign }
        const box = { x: spot.x - plate.w / 2, y: spot.y - plate.h / 2, w: plate.w, h: plate.h }
        const hits = graphicHits(markup.join("\n"), box)
        const onWall = boxHitsPolygons(markup.join("\n"), box, "wall")
        const score = hits.length + (hits.includes("стрелка") || hits.includes("ручка") ? 8 : 0) + (onWall ? 12 : 0)
        if (score < bestScore) {
          best = spot
          bestScore = score
        }
        if (score === 0) return spot
      }
    }
  }
  return best
}

function knobHost(at: V3, panes: Model["panes"]): Model["panes"][number] | undefined {
  return panes.find((pane) => {
    if (pane.role === "return") {
      const y0 = Math.min(pane.a.y, pane.b.y)
      const y1 = Math.max(pane.a.y, pane.b.y)
      return Math.abs(at.x - pane.a.x) < 3 && at.y >= y0 - 1 && at.y <= y1 + 1
    }
    const x0 = Math.min(pane.a.x, pane.b.x)
    const x1 = Math.max(pane.a.x, pane.b.x)
    return Math.abs(at.y - pane.a.y) < 3 && at.x >= x0 - 1 && at.x <= x1 + 1
  })
}

function knobMark(cx: number, cy: number, id: string, metal: Metal): string {
  const radius = style.knobPaperRadius
  const shine = { x: cx - radius * 0.32, y: cy - radius * 0.36 }
  return `<g data-part="knob">
    <circle data-part="handle" data-type="knob"${id} cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}" fill="${metal.fill}" stroke="${metal.stroke}" stroke-width="0.28"/>
    <circle data-part="knob-shine" cx="${n(shine.x)}" cy="${n(shine.y)}" r="${n(radius * 0.28)}" fill="${metal.shine}"/>
  </g>`
}

function sideCircleCenter(glass: P2[] | null, cy: number, jointX: number | null): P2 {
  if (!glass?.length) return { x: 0, y: cy }
  const left = Math.min(...glass.map((point) => point.x))
  const right = Math.max(...glass.map((point) => point.x))
  const radius = style.knobPaperRadius
  let best = (left + right) / 2
  let bestGap = -Infinity
  for (let cx = left + radius + 0.4; cx <= right - radius - 0.4; cx += 0.05) {
    let gap = Infinity
    for (let i = 0; i < glass.length; i++) {
      const a = glass[i]
      const b = glass[(i + 1) % glass.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len2 = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / len2))
      gap = Math.min(gap, Math.hypot(a.x + dx * t - cx, a.y + dy * t - cy) - radius)
    }
    if (jointX != null) gap = Math.min(gap, Math.abs(jointX - cx) - radius)
    if (gap > bestGap) {
      bestGap = gap
      best = cx
    }
  }
  return { x: best, y: cy }
}

function paperHeightDim(knob: P2, floorY: number, label: string, side: 1 | -1): string {
  const radius = style.knobPaperRadius
  const x = knob.x + side * 13.2
  const top = knob.y
  const bottom = floorY
  const sizePt = 9
  const plate = textSize(label, sizePt)
  const mid = top + 16
  const gap = plate.h / 2 + 0.7
  const rim = knob.x + side * radius
  return `<g data-part="dim" data-value="${label}">
    <line data-part="dim-ext" data-dim-value="${label}" x1="${n(rim)}" y1="${n(knob.y)}" x2="${n(x)}" y2="${n(knob.y)}" stroke="${style.dim}" stroke-width="0.16" stroke-dasharray="1.15 0.75"/>
    <line data-part="dim-line" data-dim-value="${label}" x1="${n(x)}" y1="${n(top)}" x2="${n(x)}" y2="${n(mid - gap)}" stroke="${style.dim}" stroke-width="0.18"/>
    <line data-part="dim-line" data-dim-value="${label}" x1="${n(x)}" y1="${n(mid + gap)}" x2="${n(x)}" y2="${n(bottom)}" stroke="${style.dim}" stroke-width="0.18"/>
    ${arrowHead({ x, y: top }, { x: 0, y: -1 }, style.dim, 1, label)}
    ${arrowHead({ x, y: bottom }, { x: 0, y: 1 }, style.dim, 1, label)}
    <rect data-part="dim-back" x="${n(x - plate.w / 2 - 0.4)}" y="${n(mid - plate.h / 2 - 0.3)}" width="${n(plate.w + 0.8)}" height="${n(plate.h + 0.6)}" fill="#ffffff"/>
    ${text(x, mid, label, sizePt, style.dim)}
  </g>`
}

function flatOffsetDim(edgeX: number, knobX: number, y: number, label: string): { markup: string; top: number; bottom: number } {
  const x1 = Math.min(edgeX, knobX)
  const x2 = Math.max(edgeX, knobX)
  const sizePt = 9
  const plate = textSize(label, sizePt)
  const mid = { x: (x1 + x2) / 2, y: y + plate.h / 2 + 1.6 }
  const top = mid.y - plate.h / 2 - 0.6
  const bottom = mid.y + plate.h / 2 + 0.6
  return {
    top,
    bottom,
    markup: `<g data-part="dim" data-value="${label}">
    <line data-part="dim-line" data-dim-value="${label}" x1="${n(x1)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y)}" stroke="${style.dim}" stroke-width="0.18"/>
    ${arrowHead({ x: x1, y }, { x: -1, y: 0 }, style.dim, 0.62, label)}
    ${arrowHead({ x: x2, y }, { x: 1, y: 0 }, style.dim, 0.62, label)}
    <rect data-part="dim-back" x="${n(mid.x - plate.w / 2 - 0.5)}" y="${n(top)}" width="${n(plate.w + 1)}" height="${n(bottom - top)}" fill="#ffffff"/>
    ${text(mid.x, mid.y, label, sizePt, style.dim)}
  </g>`,
  }
}

function openJoint(parts: string[], x: number, top: number, bottom: number): void {
  const index = parts.findIndex((part) => part.includes('data-part="joint"'))
  if (index < 0) return
  const line = parts[index]
  const y1 = Number(/y1="([^"]+)"/.exec(line)?.[1])
  const y2 = Number(/y2="([^"]+)"/.exec(line)?.[1])
  const lo = Math.min(y1, y2)
  const hi = Math.max(y1, y2)
  const base = `stroke="${style.edge}" stroke-width="${style.jointStroke}" data-part="joint"`
  parts.splice(
    index,
    1,
    `<line x1="${n(x)}" y1="${n(lo)}" x2="${n(x)}" y2="${n(top)}" ${base}/>`,
    `<line x1="${n(x)}" y1="${n(bottom)}" x2="${n(x)}" y2="${n(hi)}" ${base}/>`,
  )
}

function ellipsePoints(center: P2, rx: number, ry: number, angle: number, pad = 0): P2[] {
  const points: P2[] = []
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2
    const lx = (rx + pad) * Math.cos(t)
    const ly = (ry + pad) * Math.sin(t)
    points.push({ x: center.x + lx * cos - ly * sin, y: center.y + lx * sin + ly * cos })
  }
  return points
}

function knobLeader(knob: P2, tip: P2, label: string): string {
  const dx = tip.x - knob.x
  const dy = tip.y - knob.y
  const len = Math.hypot(dx, dy) || 1
  const rim = { x: knob.x + (dx / len) * (style.knobPaperRadius + 1), y: knob.y + (dy / len) * (style.knobPaperRadius + 1) }
  return `<line data-part="dim-ext" data-dim-value="${label}" x1="${n(rim.x)}" y1="${n(rim.y)}" x2="${n(tip.x)}" y2="${n(tip.y)}" stroke="${style.dim}" stroke-width="0.16" stroke-dasharray="1.15 0.75"/>`
}

function retreatFromWalls(x1: number, y1: number, x2: number, y2: number, markup: string): { x1: number; y1: number; x2: number; y2: number } {
  const walls = polygonsOf(markup, "wall")
  if (!walls.length) return { x1, y1, x2, y2 }
  const at = (t: number) => ({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t })
  const inside = (t: number) => walls.some((wall) => pointInPoly(at(t).x, at(t).y, wall))
  let t0 = 0
  let t1 = 1
  for (let i = 0; i < 8 && inside(t0); i++) t0 += 0.08
  for (let i = 0; i < 8 && inside(t1); i++) t1 -= 0.08
  if (t0 >= t1 - 0.2) return { x1, y1, x2, y2 }
  const a = at(t0)
  const b = at(t1)
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
}

function arrowHead(tip: P2, dir: P2, color: string, scale = 1, mark = ""): string {
  const [p1, p2, p3] = arrowPoints(tip, dir, scale)
  const tag = mark ? ` data-dim-value="${mark}"` : ""
  return `<polygon data-part="arrow"${tag} points="${n(p1.x)},${n(p1.y)} ${n(p2.x)},${n(p2.y)} ${n(p3.x)},${n(p3.y)}" fill="${color}" stroke="${color}"/>`
}

function arrowPoints(tip: P2, dir: P2, scale = 1): [P2, P2, P2] {
  const len = Math.hypot(dir.x, dir.y) || 1
  const ux = dir.x / len
  const uy = dir.y / len
  const s = 2.15 * scale
  const w = 1.15 * scale
  const bx = tip.x - ux * s
  const by = tip.y - uy * s
  return [tip, { x: bx - uy * w, y: by + ux * w }, { x: bx + uy * w, y: by - ux * w }]
}

/** Короткий размер: выносные линии, размерная линия в стороне, стрелки снаружи остриями внутрь. */
function crampedDim(a: P2, b: P2, label: string, occupied: string[]): string {
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
  const sizePt = 9
  const plate = textSize(label, sizePt)
  const markup = occupied.join("\n")
  const walls = polygonsOf(markup, "wall")
  const glasses = polygonsOf(markup, "glass")
  const knobs = [...markup.matchAll(/<circle\b([^>]*)\/>/g)]
    .filter((match) => /data-type="knob"/.test(match[1]))
    .map((match) => ({ x: attrNum(match[1], "cx"), y: attrNum(match[1], "cy"), r: attrNum(match[1], "r") }))
  let p = a
  let q = b
  if (horizontal ? p.x > q.x : p.y > q.y) [p, q] = [q, p]
  const drop = 9
  const overrun = 1.2
  const yLine = Math.max(p.y, q.y) + drop
  const xLine = Math.max(p.x, q.x) + drop
  const foot = (point: P2): P2 => (horizontal ? { x: point.x, y: yLine } : { x: xLine, y: point.y })
  const startOf = (point: P2): P2 => {
    const knob = knobs.find((item) => Math.hypot(item.x - point.x, item.y - point.y) <= item.r + 0.5)
    if (!knob) return point
    return horizontal
      ? { x: point.x, y: Math.max(point.y, knob.y + knob.r + 0.7) }
      : { x: Math.max(point.x, knob.x + knob.r + 0.7), y: point.y }
  }
  const endA = foot(p)
  const endB = foot(q)
  const ext = (from: P2, to: P2) =>
    `<line data-part="dim-ext" data-dim-value="${label}" x1="${n(from.x)}" y1="${n(from.y)}" x2="${n(to.x)}" y2="${n(to.y)}" stroke="${style.dim}" stroke-width="0.16"/>`
  const inward = horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 }
  const place = (tip: P2, into: P2) => settleArrow(tip, into, walls)
  const left = place(endA, inward)
  const right = place(endB, { x: -inward.x, y: -inward.y })
  const baseOf = (arrow: { tip: P2; dir: P2; scale: number }) => {
    const len = Math.hypot(arrow.dir.x, arrow.dir.y) || 1
    return { x: arrow.tip.x - (arrow.dir.x / len) * 2.15 * arrow.scale, y: arrow.tip.y - (arrow.dir.y / len) * 2.15 * arrow.scale }
  }
  const bases = [baseOf(left), baseOf(right), endA, endB]
  const kept = retreatFromWalls(
    Math.min(...bases.map((point) => point.x)),
    Math.min(...bases.map((point) => point.y)),
    Math.max(...bases.map((point) => point.x)),
    Math.max(...bases.map((point) => point.y)),
    markup,
  )
  const lineA = horizontal ? { x: kept.x1, y: yLine } : { x: xLine, y: kept.y1 }
  const lineB = horizontal ? { x: kept.x2, y: yLine } : { x: xLine, y: kept.y2 }
  const mid = { x: (endA.x + endB.x) / 2, y: (endA.y + endB.y) / 2 }
  const along = horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 }
  const labelAt = placeCrampedLabel(mid, along, horizontal, plate, markup, glasses)
  const tail = horizontal ? { x: 0, y: overrun } : { x: overrun, y: 0 }
  return `<g data-part="dim" data-value="${label}">
    ${ext(startOf(p), { x: endA.x + tail.x, y: endA.y + tail.y })}
    ${ext(startOf(q), { x: endB.x + tail.x, y: endB.y + tail.y })}
    <line data-part="dim-line" data-dim-value="${label}" x1="${n(lineA.x)}" y1="${n(lineA.y)}" x2="${n(lineB.x)}" y2="${n(lineB.y)}" stroke="${style.dim}" stroke-width="0.18"/>
    ${arrowHead(left.tip, left.dir, style.dim, left.scale, label)}
    ${arrowHead(right.tip, right.dir, style.dim, right.scale, label)}
    <rect data-part="dim-back" x="${n(labelAt.x - plate.w / 2 - 0.6)}" y="${n(labelAt.y - plate.h / 2 - 0.4)}" width="${n(plate.w + 1.2)}" height="${n(plate.h + 0.8)}" fill="#ffffff"/>
    ${text(labelAt.x, labelAt.y, label, sizePt, style.dim)}
  </g>`
}

function settleArrow(tip: P2, inward: P2, walls: P2[][]): { tip: P2; dir: P2; scale: number } {
  const clear = (point: P2) => {
    let cursor = point
    for (let step = 0; step < 14 && walls.some((wall) => pointInPoly(cursor.x, cursor.y, wall)); step++) {
      cursor = { x: cursor.x + inward.x * 0.45, y: cursor.y + inward.y * 0.45 }
    }
    return cursor
  }
  const at = clear(tip)
  const hits = (dir: P2, scale: number) => walls.length > 0 && arrowHitsWalls(arrowPoints(at, dir, scale), walls)
  if (!hits(inward, 1)) return { tip: at, dir: inward, scale: 1 }
  const flipped = { x: -inward.x, y: -inward.y }
  if (!hits(flipped, 1)) return { tip: at, dir: flipped, scale: 1 }
  for (const scale of [0.75, 0.55]) {
    if (!hits(inward, scale)) return { tip: at, dir: inward, scale }
    if (!hits(flipped, scale)) return { tip: at, dir: flipped, scale }
  }
  return { tip: at, dir: inward, scale: 0.55 }
}

function arrowHitsWalls(points: P2[], walls: P2[][]): boolean {
  if (points.some((point) => walls.some((wall) => pointInPoly(point.x, point.y, wall)))) return true
  return walls.some((wall) => wall.some((point, index) => {
    const next = wall[(index + 1) % wall.length]
    return points.some((start, i) => {
      const end = points[(i + 1) % points.length]
      return segmentsCross(start.x, start.y, end.x, end.y, point.x, point.y, next.x, next.y)
    })
  }))
}

function placeCrampedLabel(mid: P2, along: P2, horizontal: boolean, plate: { w: number; h: number }, markup: string, glasses: P2[][]): P2 {
  const down = horizontal ? { x: 0, y: 1 } : { x: -1, y: 0 }
  let best = { x: mid.x + down.x * (plate.h / 2 + 1.8), y: mid.y + down.y * (plate.h / 2 + 1.8) }
  let bestScore = Number.POSITIVE_INFINITY
  for (const lift of [plate.h / 2 + 1.8, plate.h / 2 + 4.2]) {
    for (const shift of [0, 3, -3, 6, -6, 10, -10]) {
      const spot = { x: mid.x + along.x * shift + down.x * lift, y: mid.y + along.y * shift + down.y * lift }
      const box = { x: spot.x - plate.w / 2, y: spot.y - plate.h / 2, w: plate.w, h: plate.h }
      const hits = graphicHits(markup, box)
      const onWall = boxHitsPolygons(markup, box, "wall")
      const onGlass = glasses.some((glass) => pointInPoly(spot.x, spot.y, glass))
      const score = hits.length * 3 + (onWall ? 20 : 0) + (onGlass ? 0 : 6)
      if (score < bestScore) {
        best = spot
        bestScore = score
      }
      if (score === 0) return spot
    }
  }
  return best
}

/** Плоский Г-профиль: полка на кромке стекла, плечо по косой стены, одинаковая толщина, фаска снаружи. */
function stabilizerRibbon(a: P2, bend: P2, end: P2, thick: number, metal: Metal): string {
  const d1 = unit2(bend, a)
  const d2 = unit2(end, bend)
  const n1 = upNormal(d1)
  const n2 = upNormal(d2)
  const outerA = add2(a, n1, thick)
  const outerBend = add2(bend, n1, thick)
  const outerEnd = add2(end, n2, thick)
  const miter = lineHit(outerA, d1, add2(bend, n2, thick), d2)
  let chamferA = outerBend
  let chamferE = add2(bend, n2, thick)
  if (miter && (miter.x - bend.x) * n1.x + (miter.y - bend.y) * n1.y > thick * 0.35) {
    const reachA = Math.hypot(miter.x - outerA.x, miter.y - outerA.y)
    const reachE = Math.hypot(miter.x - outerEnd.x, miter.y - outerEnd.y)
    const cut = Math.min(thick * 1.05, reachA * 0.45, reachE * 0.45)
    chamferA = add2(miter, unit2(outerA, miter), Math.max(cut, 0.15))
    chamferE = add2(miter, unit2(outerEnd, miter), Math.max(cut, 0.15))
  }
  return poly([a, bend, end, outerEnd, chamferE, chamferA, outerA], metal.fill, metal.stroke, 0.2, `data-part="stabilizer"`)
}

function stabilizerPlate(bend: P2, end: P2, thick: number): { x: number; y: number; rx: number; ry: number; angle: number } {
  const dir = unit2(end, bend)
  const normal = upNormal(dir)
  const center = add2(end, normal, thick / 2)
  const angle = Math.atan2(dir.y, dir.x) * 180 / Math.PI
  return { x: center.x, y: center.y, rx: thick * 0.78, ry: thick * 1.05, angle }
}

function upNormal(d: P2): P2 {
  const left = { x: d.y, y: -d.x }
  const right = { x: -d.y, y: d.x }
  return left.y <= right.y ? left : right
}

function lineHit(origin: P2, dir: P2, other: P2, otherDir: P2): P2 | null {
  const den = dir.x * otherDir.y - dir.y * otherDir.x
  if (Math.abs(den) < 1e-6) return null
  const t = ((other.x - origin.x) * otherDir.y - (other.y - origin.y) * otherDir.x) / den
  return { x: origin.x + dir.x * t, y: origin.y + dir.y * t }
}

function leaderToBox(anchor: P2, spot: P2, boxW: number, boxH: number): string {
  const dx = spot.x - anchor.x
  const dy = spot.y - anchor.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const tx = Math.abs(ux) < 1e-4 ? Number.POSITIVE_INFINITY : (boxW / 2) / Math.abs(ux)
  const ty = Math.abs(uy) < 1e-4 ? Number.POSITIVE_INFINITY : (boxH / 2) / Math.abs(uy)
  const stop = Math.min(tx, ty) + 2.6
  if (len - stop < 1.4 || stop > len) return ""
  const tip = { x: spot.x - ux * stop, y: spot.y - uy * stop }
  const box = { x: spot.x - boxW / 2, y: spot.y - boxH / 2, w: boxW, h: boxH }
  if (segmentHitsBox(anchor.x, anchor.y, tip.x, tip.y, box)) return ""
  return `<line data-part="leader" x1="${n(anchor.x)}" y1="${n(anchor.y)}" x2="${n(tip.x)}" y2="${n(tip.y)}" stroke="${style.barDark}" stroke-width="0.22"/>`
}

function unit2(b: P2, a: P2): P2 {
  const x = b.x - a.x
  const y = b.y - a.y
  const len = Math.hypot(x, y) || 1
  return { x: x / len, y: y / len }
}

function add2(p: P2, d: P2, k: number): P2 {
  return { x: p.x + d.x * k, y: p.y + d.y * k }
}

function poly(pts: P2[], fill: string, stroke: string, sw: number, extra = ""): string {
  return `<polygon points="${pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="miter" ${extra}/>`
}

function polygonById(markup: string[], id: string): P2[] | null {
  for (const part of markup) {
    if (!part.includes('data-part="glass"') || !part.includes(`data-id="${id}"`)) continue
    const raw = /points="([^"]+)"/.exec(part)?.[1]
    if (!raw) continue
    return pointList(raw)
  }
  return null
}

function placeCaption(prefer: P2, lines: string[], glass: P2[] | null, markup: string[]): { spot: P2; size: number } {
  if (!glass) return { spot: nudgeLabel(prefer, lines[0] ?? "", 8, markup, prefer), size: 8 }
  for (const size of [8, 7, 6]) {
    const block = blockSize(lines, size)
    const spots = captionSpots(prefer, glass, block.w, block.h)
    for (const spot of spots) {
      const box = { x: spot.x - block.w / 2, y: spot.y - block.h / 2, w: block.w, h: block.h }
      if (graphicHits(markup.join("\n"), box).length === 0 && !boxHitsPolygons(markup.join("\n"), box, "wall")) return { spot, size }
    }
    if (spots.length) return { spot: spots[0], size }
  }
  return { spot: prefer, size: 7 }
}

function captionSpots(prefer: P2, glass: P2[] | null, w: number, h: number): P2[] {
  const margin = 1.8
  const fits = (spot: P2) => !glass || boxInsidePolygon(glass, spot, w, h, margin)
  const spots: P2[] = []
  if (fits(prefer)) spots.push(prefer)
  if (!glass?.length) return spots.length ? spots : [prefer]
  const cx = glass.reduce((sum, p) => sum + p.x, 0) / glass.length
  const cy = glass.reduce((sum, p) => sum + p.y, 0) / glass.length
  for (const t of [0.2, 0.4, 0.65, 1]) {
    const spot = { x: prefer.x + (cx - prefer.x) * t, y: prefer.y + (cy - prefer.y) * t }
    if (fits(spot)) spots.push(spot)
  }
  for (const dy of [-8, 8, -14, 14]) {
    const spot = { x: cx, y: cy + dy }
    if (fits(spot)) spots.push(spot)
  }
  return spots
}

function blockSize(lines: string[], sizePt: number): { w: number; h: number } {
  const heights = lines.map((line) => textSize(line, sizePt))
  return {
    w: Math.max(...heights.map((item) => item.w)),
    h: heights.reduce((sum, item) => sum + item.h, 0) + Math.max(0, lines.length - 1) * 0.9,
  }
}

function boxInsidePolygon(poly: P2[], spot: P2, w: number, h: number, margin: number): boolean {
  const corners = [
    { x: spot.x - w / 2 - margin, y: spot.y - h / 2 - margin },
    { x: spot.x + w / 2 + margin, y: spot.y - h / 2 - margin },
    { x: spot.x + w / 2 + margin, y: spot.y + h / 2 + margin },
    { x: spot.x - w / 2 - margin, y: spot.y + h / 2 + margin },
  ]
  return corners.every((corner) => pointInPoly(corner.x, corner.y, poly))
}

function pointInPoly(x: number, y: number, poly: P2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const cross = (a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y + 0.00001) + a.x
    if (cross) inside = !inside
  }
  return inside
}

function textBlock(x: number, y: number, lines: string[], sizePt: number, color: string, extra: string): string {
  const block = blockSize(lines, sizePt)
  return lines.map((line, index) => {
    const lineH = textSize(line, sizePt).h
    const ly = y - block.h / 2 + lineH / 2 + index * (lineH + 0.9)
    return text(x, ly, line, sizePt, color, `${extra} data-block="1"`)
  }).join("\n")
}

function text(x: number, y: number, value: string, sizePt: number, color: string, extra = ""): string {
  const mm = sizePt * 0.3528
  const width = Math.max(value.length, 1) * mm * 0.56
  const height = mm * 1.2
  return `<text x="${n(x)}" y="${n(y)}" font-size="${n(mm)}" fill="${color}" text-anchor="middle" dominant-baseline="middle" data-text="1" data-box-w="${n(width)}" data-box-h="${n(height)}" ${extra}>${esc(value)}</text>`
}

export type TextBox = { text: string; x: number; y: number; w: number; h: number; header: boolean }

/** Прямоугольники подписей: x/y — левый верх, ось Y вниз. */
export function textBoxes(svg: string): TextBox[] {
  const boxes: TextBox[] = []
  for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const attrs = match[1]
    const label = match[2].trim()
    if (!label || !attrs.includes('data-text="1"')) continue
    const x = Number(/x="([^"]+)"/.exec(attrs)?.[1])
    const y = Number(/y="([^"]+)"/.exec(attrs)?.[1])
    const w = Number(/data-box-w="([^"]+)"/.exec(attrs)?.[1])
    const h = Number(/data-box-h="([^"]+)"/.exec(attrs)?.[1])
    const upright = Math.abs(Number(/data-rotate="([^"]+)"/.exec(attrs)?.[1] ?? 0)) % 180 === 90
    const boxW = upright ? h : w
    const boxH = upright ? w : h
    boxes.push({ text: label, x: x - boxW / 2, y: y - boxH / 2, w: boxW, h: boxH, header: attrs.includes('data-role="header"') })
  }
  return boxes
}

type Box = { x: number; y: number; w: number; h: number }

function textSize(value: string, sizePt: number): { w: number; h: number } {
  const mm = sizePt * 0.3528
  return { w: Math.max(value.length, 1) * mm * 0.56, h: mm * 1.2 }
}

function boxesOverlap(a: Box, b: Box, gap = 0.4): boolean {
  return a.x + a.w + gap > b.x && b.x + b.w + gap > a.x && a.y + a.h + gap > b.y && b.y + b.h + gap > a.y
}

function nudgePaneLabel(anchor: P2, value: string, sizePt: number, markup: string[], vertical: boolean, paneId: string): P2 {
  const plate = textSize(value, sizePt)
  const w = vertical ? plate.h : plate.w
  const h = vertical ? plate.w : plate.h
  const glass = polygonById(markup, paneId)
  const clear = (spot: P2) => {
    if (glass && !pointInPoly(spot.x, spot.y, glass)) return false
    return !markupHits(markup, { x: spot.x - w / 2, y: spot.y - h / 2, w, h })
  }
  if (clear(anchor)) return anchor
  for (const d of [8, 14, 20, 28]) {
    const tries = vertical
      ? [{ x: anchor.x - d, y: anchor.y }, { x: anchor.x + d, y: anchor.y }, { x: anchor.x, y: anchor.y + d }, { x: anchor.x, y: anchor.y - d }]
      : [{ x: anchor.x, y: anchor.y - d }, { x: anchor.x, y: anchor.y + d }, { x: anchor.x - d, y: anchor.y }, { x: anchor.x + d, y: anchor.y }]
    for (const spot of tries) if (clear(spot)) return spot
  }
  return anchor
}

function nudgeLabel(anchor: P2, value: string, sizePt: number, markup: string[], prefer?: P2): P2 {
  const { w, h } = textSize(value, sizePt)
  const shifts = [8, 12, 16, 22, 28, 36]
  const tries: P2[] = []
  if (prefer) tries.push(prefer)
  for (const d of shifts) {
    tries.push({ x: anchor.x, y: anchor.y + d }, { x: anchor.x, y: anchor.y - d })
    tries.push({ x: anchor.x - d, y: anchor.y + d }, { x: anchor.x + d, y: anchor.y + d })
    tries.push({ x: anchor.x - d * 1.4, y: anchor.y + d * 0.4 }, { x: anchor.x + d * 1.4, y: anchor.y + d * 0.4 })
  }
  for (const spot of tries) {
    const box = { x: spot.x - w / 2, y: spot.y - h / 2, w, h }
    if (!markupHits(markup, box)) return spot
  }
  return prefer ?? { x: anchor.x, y: anchor.y + 20 }
}

function markupHits(markup: string[], box: Box): boolean {
  return graphicHits(markup.join("\n"), box).length > 0
}

function attrNum(attrs: string, name: string): number {
  return Number(new RegExp(`${name}="([^"]+)"`).exec(attrs)?.[1])
}

function segmentHitsBox(x1: number, y1: number, x2: number, y2: number, box: Box): boolean {
  const inside = (px: number, py: number) => px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h
  if (inside(x1, y1) || inside(x2, y2)) return true
  const edges: [number, number, number, number][] = [
    [box.x, box.y, box.x + box.w, box.y],
    [box.x + box.w, box.y, box.x + box.w, box.y + box.h],
    [box.x + box.w, box.y + box.h, box.x, box.y + box.h],
    [box.x, box.y + box.h, box.x, box.y],
  ]
  return edges.some(([ax, ay, bx, by]) => segmentsCross(x1, y1, x2, y2, ax, ay, bx, by))
}

function segmentsCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const cross = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qy - py) * (rx - qx) - (qx - px) * (ry - qy)
  const d1 = cross(cx, cy, dx, dy, ax, ay)
  const d2 = cross(cx, cy, dx, dy, bx, by)
  const d3 = cross(ax, ay, bx, by, cx, cy)
  const d4 = cross(ax, ay, bx, by, dx, dy)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

function circleHitsBox(cx: number, cy: number, r: number, box: Box): boolean {
  const qx = Math.max(box.x, Math.min(cx, box.x + box.w))
  const qy = Math.max(box.y, Math.min(cy, box.y + box.h))
  return (cx - qx) ** 2 + (cy - qy) ** 2 <= r * r
}

function pointList(raw: string): P2[] {
  return raw
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, y] = pair.split(",").map(Number)
      return { x, y }
    })
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
}

/** Чем подпись пересеклась: петля, коннектор, ролик, ручка или линия. */
function graphicHits(svg: string, box: Box): string[] {
  const hits: string[] = []
  const pad = 0.45
  const area = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
  for (const match of svg.matchAll(/<rect\b([^>]*)\/>/g)) {
    const attrs = match[1]
    const part = /data-part="([^"]+)"/.exec(attrs)?.[1]
    if (part !== "hinge" && part !== "fitting" && part !== "corner-joint") continue
    const rect = { x: attrNum(attrs, "x"), y: attrNum(attrs, "y"), w: attrNum(attrs, "width"), h: attrNum(attrs, "height") }
    if (boxesOverlap(area, rect, 0)) hits.push(part === "fitting" || part === "corner-joint" ? "коннектор" : "петля")
  }
  for (const match of svg.matchAll(/<circle\b([^>]*)\/>/g)) {
    const attrs = match[1]
    const part = /data-part="([^"]+)"/.exec(attrs)?.[1] ?? ""
    if (part !== "roller" && part !== "handle") continue
    if (circleHitsBox(attrNum(attrs, "cx"), attrNum(attrs, "cy"), attrNum(attrs, "r"), area)) {
      hits.push(part === "roller" ? "ролик" : "ручка")
    }
  }
  for (const match of svg.matchAll(/<line\b([^>]*)\/>/g)) {
    const attrs = match[1]
    const part = /data-part="([^"]+)"/.exec(attrs)?.[1] ?? "line"
    if (part === "header-rule" || part === "plan" || part === "wall-edge" || part === "leader" || part === "angle-mark") continue
    if (segmentHitsBox(attrNum(attrs, "x1"), attrNum(attrs, "y1"), attrNum(attrs, "x2"), attrNum(attrs, "y2"), area)) {
      hits.push(part === "dim-line" || part === "dim-ext" ? "размерная линия" : part === "handle" ? "ручка" : "линия")
    }
  }
  for (const match of svg.matchAll(/<(?:polyline|polygon)\b([^>]*)\/>/g)) {
    const attrs = match[1]
    const part = /data-part="([^"]+)"/.exec(attrs)?.[1] ?? ""
    if (part === "wall" || part === "wall-face" || part === "track-face" || part === "frost" || part === "finish-edge" || part === "plan" || part === "angle-mark") continue
    const points = pointList(/points="([^"]+)"/.exec(attrs)?.[1] ?? "")
    const closed = part === "arrow" && points.length > 2 ? [...points, points[0]] : points
    for (let i = 1; i < closed.length; i++) {
      const a = closed[i - 1]
      const b = closed[i]
      if (segmentHitsBox(a.x, a.y, b.x, b.y, area)) {
        hits.push(part === "arrow" ? "стрелка" : "линия")
        break
      }
    }
  }
  return hits
}

export function graphicClashes(svg: string): string[] {
  const clashes: string[] = []
  for (const box of textBoxes(svg)) {
    if (box.header) continue
    const found = [...new Set(graphicHits(svg, box))]
    for (const what of found) clashes.push(`${box.text} × ${what}`)
  }
  return clashes
}

function boxHitsPolygons(svg: string, box: Box, part: string): boolean {
  const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  for (const poly of polygonsOf(svg, part)) {
    if (pointInPoly(center.x, center.y, poly)) return true
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      if (segmentHitsBox(a.x, a.y, b.x, b.y, box)) return true
    }
  }
  return false
}

function polygonsOf(svg: string, part: string): P2[][] {
  const found: P2[][] = []
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    if (!match[1].includes(`data-part="${part}"`)) continue
    const raw = /points="([^"]+)"/.exec(match[1])?.[1]
    if (raw) found.push(pointList(raw))
  }
  return found
}

/** Размерные линии не пересекают друг друга и не заходят на стену. Стрелки тоже не на стене. */
/** Размерные линии и стрелки не пересекают фурнитуру. Кружки ручек не наезжают друг на друга. */
/** Кнопка целиком внутри полигона своего стекла. */
export function hardwareOutside(svg: string): string[] {
  const glasses = new Map<string, P2[]>()
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    if (!match[1].includes('data-part="glass"')) continue
    const id = /data-id="([^"]+)"/.exec(match[1])?.[1]
    const raw = /points="([^"]+)"/.exec(match[1])?.[1]
    if (id && raw) glasses.set(id, pointList(raw))
  }
  const hits: string[] = []
  for (const match of svg.matchAll(/<circle\b([^>]*)\/>/g)) {
    if (!/data-part="handle"/.test(match[1]) || !/data-type="knob"/.test(match[1])) continue
    const id = /data-id="([^"]+)"/.exec(match[1])?.[1] ?? ""
    const glass = glasses.get(id)
    if (!glass) continue
    const cx = attrNum(match[1], "cx")
    const cy = attrNum(match[1], "cy")
    const r = attrNum(match[1], "r")
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2
      const x = cx + Math.cos(t) * r
      const y = cy + Math.sin(t) * r
      if (!pointInPoly(x, y, glass)) {
        hits.push(`${id} кружок`)
        break
      }
    }
  }
  for (const match of svg.matchAll(/<ellipse\b([^>]*)\/>/g)) {
    if (!/data-part="handle"/.test(match[1])) continue
    const id = /data-id="([^"]+)"/.exec(match[1])?.[1] ?? ""
    const glass = glasses.get(id)
    if (!glass) continue
    const cx = attrNum(match[1], "cx")
    const cy = attrNum(match[1], "cy")
    const rx = attrNum(match[1], "rx")
    const ry = attrNum(match[1], "ry")
    const angle = (Number(/rotate\(([^ )]+)/.exec(match[1])?.[1] ?? 0) * Math.PI) / 180
    if (ellipsePoints({ x: cx, y: cy }, rx, ry, angle, 0.2).some((point) => !pointInPoly(point.x, point.y, glass))) {
      hits.push(`${id} эллипс`)
    }
  }
  return hits
}

export function hardwareConflicts(svg: string): string[] {
  const hits: string[] = []
  const knobs = [...svg.matchAll(/<circle\b([^>]*)\/>/g)]
    .filter((match) => /data-part="handle"/.test(match[1]))
    .map((match) => ({ x: attrNum(match[1], "cx"), y: attrNum(match[1], "cy"), r: attrNum(match[1], "r") }))
  const bars = [...svg.matchAll(/<line\b([^>]*)\/>/g)]
    .filter((match) => /data-part="handle"/.test(match[1]))
    .map((match) => ({
      x1: attrNum(match[1], "x1"),
      y1: attrNum(match[1], "y1"),
      x2: attrNum(match[1], "x2"),
      y2: attrNum(match[1], "y2"),
    }))
  const dims = [...svg.matchAll(/<line\b([^>]*)\/>/g)]
    .filter((match) => /data-part="dim-line"/.test(match[1]) || /data-part="dim-ext"/.test(match[1]))
    .map((match) => ({
      value: /data-dim-value="([^"]+)"/.exec(match[1])?.[1] ?? "размер",
      x1: attrNum(match[1], "x1"),
      y1: attrNum(match[1], "y1"),
      x2: attrNum(match[1], "x2"),
      y2: attrNum(match[1], "y2"),
    }))
  for (const line of dims) {
    for (const knob of knobs) {
      if (segmentHitsCircle(line.x1, line.y1, line.x2, line.y2, knob.x, knob.y, knob.r - 0.2)) hits.push(`${line.value} × ручка`)
    }
    for (const bar of bars) {
      if (segmentsCross(line.x1, line.y1, line.x2, line.y2, bar.x1, bar.y1, bar.x2, bar.y2)) hits.push(`${line.value} × ручка`)
    }
  }
  for (const arrow of polygonsOf(svg, "arrow")) {
    for (const knob of knobs) {
      const inside = arrow.some((point) => Math.hypot(point.x - knob.x, point.y - knob.y) < knob.r - 0.15)
      const crosses = arrow.some((point, index) => {
        const next = arrow[(index + 1) % arrow.length]
        return segmentHitsCircle(point.x, point.y, next.x, next.y, knob.x, knob.y, knob.r - 0.15)
      })
      if (inside || crosses) hits.push("стрелка × ручка")
    }
  }
  const ellipses = [...svg.matchAll(/<ellipse\b([^>]*)\/>/g)]
    .filter((match) => /data-part="handle"/.test(match[1]))
    .map((match) => ({
      x: attrNum(match[1], "cx"),
      y: attrNum(match[1], "cy"),
      rx: attrNum(match[1], "rx"),
      ry: attrNum(match[1], "ry"),
      angle: (Number(/rotate\(([^ )]+)/.exec(match[1])?.[1] ?? 0) * Math.PI) / 180,
    }))
  for (const line of dims) {
    for (const ellipse of ellipses) {
      const points = ellipsePoints({ x: ellipse.x, y: ellipse.y }, ellipse.rx, ellipse.ry, ellipse.angle)
      if (points.some((point) => segmentHitsCircle(line.x1, line.y1, line.x2, line.y2, point.x, point.y, 0.35))) {
        hits.push(`${line.value} × ручка`)
      }
    }
  }
  for (let i = 0; i < knobs.length; i++) {
    for (let j = i + 1; j < knobs.length; j++) {
      const gap = Math.hypot(knobs[i].x - knobs[j].x, knobs[i].y - knobs[j].y)
      if (gap < knobs[i].r + knobs[j].r + 0.6) hits.push("ручка × ручка")
    }
  }
  return [...new Set(hits)]
}

function segmentHitsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / len2))
  return Math.hypot(x1 + dx * t - cx, y1 + dy * t - cy) < r
}

/** Наконечники одного размера не наезжают друг на друга и не касаются фурнитуры. */
export function arrowHeadConflicts(svg: string): string[] {
  const arrows: { value: string; points: P2[] }[] = []
  const hits: string[] = []
  for (const group of svg.matchAll(/<g data-part="dim"[^>]*>([\s\S]*?)<\/g>/g)) {
    const value = /data-value="([^"]+)"/.exec(group[0])?.[1] ?? ""
    const heads = [...group[1].matchAll(/<polygon\b([^>]*)\/>/g)]
      .filter((match) => /data-part="arrow"/.test(match[1]))
      .map((match) => pointList(/points="([^"]+)"/.exec(match[1])?.[1] ?? ""))
    heads.forEach((points) => arrows.push({ value, points }))
    for (let i = 0; i < heads.length; i++) {
      for (let j = i + 1; j < heads.length; j++) {
        if (polysTouch(heads[i], heads[j], 0.2)) hits.push(`${value}: стрелки`)
      }
    }
  }
  const hardware = hardwareShapes(svg)
  for (const arrow of arrows) {
    if (arrow.points.some((point) => hardware.circles.some((circle) => Math.hypot(point.x - circle.x, point.y - circle.y) < circle.r + 0.2))) {
      hits.push(`${arrow.value}: стрелка × фурнитура`)
    }
    for (let i = 0; i < arrow.points.length; i++) {
      const start = arrow.points[i]
      const end = arrow.points[(i + 1) % arrow.points.length]
      if (hardware.circles.some((circle) => segmentHitsCircle(start.x, start.y, end.x, end.y, circle.x, circle.y, circle.r + 0.2))) {
        hits.push(`${arrow.value}: стрелка × фурнитура`)
      }
      if (hardware.lines.some((line) => segmentsCross(start.x, start.y, end.x, end.y, line.x1, line.y1, line.x2, line.y2)
        || distToSegment(start.x, start.y, line.x1, line.y1, line.x2, line.y2) < 0.2)) {
        hits.push(`${arrow.value}: стрелка × фурнитура`)
      }
    }
  }
  return [...new Set(hits)]
}

function hardwareShapes(svg: string): { circles: { x: number; y: number; r: number }[]; lines: { x1: number; y1: number; x2: number; y2: number }[] } {
  const circles = [...svg.matchAll(/<circle\b([^>]*)\/>/g)]
    .filter((match) => /data-part="(?:handle|roller)"/.test(match[1]))
    .map((match) => ({ x: attrNum(match[1], "cx"), y: attrNum(match[1], "cy"), r: attrNum(match[1], "r") }))
  const lines: { x1: number; y1: number; x2: number; y2: number }[] = []
  for (const match of svg.matchAll(/<rect\b([^>]*)\/>/g)) {
    if (!/data-part="(?:hinge|fitting|corner-joint)"/.test(match[1])) continue
    const x = attrNum(match[1], "x")
    const y = attrNum(match[1], "y")
    const w = attrNum(match[1], "width")
    const h = attrNum(match[1], "height")
    lines.push({ x1: x, y1: y, x2: x + w, y2: y }, { x1: x + w, y1: y, x2: x + w, y2: y + h }, { x1: x + w, y1: y + h, x2: x, y2: y + h }, { x1: x, y1: y + h, x2: x, y2: y })
  }
  return { circles, lines }
}

function polysTouch(a: P2[], b: P2[], pad: number): boolean {
  const near = (poly: P2[], point: P2) => pointInPoly(point.x, point.y, poly) || poly.some((start, index) => {
    const end = poly[(index + 1) % poly.length]
    return distToSegment(point.x, point.y, start.x, start.y, end.x, end.y) < pad
  })
  if (a.some((point) => near(b, point)) || b.some((point) => near(a, point))) return true
  return a.some((start, index) => {
    const end = a[(index + 1) % a.length]
    return b.some((other, i) => {
      const next = b[(i + 1) % b.length]
      return segmentsCross(start.x, start.y, end.x, end.y, other.x, other.y, next.x, next.y)
    })
  })
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2))
  return Math.hypot(x1 + dx * t - px, y1 + dy * t - py)
}

export function dimensionConflicts(svg: string): string[] {
  const lines = [...svg.matchAll(/<line\b([^>]*)\/>/g)]
    .filter((match) => /data-part="dim-line"/.test(match[1]))
    .map((match) => ({
      value: /data-dim-value="([^"]+)"/.exec(match[1])?.[1] ?? "",
      x1: attrNum(match[1], "x1"),
      y1: attrNum(match[1], "y1"),
      x2: attrNum(match[1], "x2"),
      y2: attrNum(match[1], "y2"),
    }))
  const hits: string[] = []
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[i].value === lines[j].value) continue
      const a = lines[i]
      const b = lines[j]
      if (segmentsCross(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2)) hits.push(`${a.value} × ${b.value}`)
    }
  }
  const walls = polygonsOf(svg, "wall")
  for (const line of lines) {
    if (segmentHitsPolygons(line.x1, line.y1, line.x2, line.y2, walls)) hits.push(`${line.value} × стена`)
  }
  for (const arrow of polygonsOf(svg, "arrow")) {
    const cx = arrow.reduce((sum, point) => sum + point.x, 0) / arrow.length
    const cy = arrow.reduce((sum, point) => sum + point.y, 0) / arrow.length
    if (walls.some((wall) => pointInPoly(cx, cy, wall))) hits.push("стрелка × стена")
  }
  return [...new Set(hits)]
}

function segmentHitsPolygons(x1: number, y1: number, x2: number, y2: number, polys: P2[][]): boolean {
  if (polys.some((poly) => pointInPoly(x1, y1, poly) || pointInPoly(x2, y2, poly))) return true
  return polys.some((poly) => poly.some((point, index) => {
    const next = poly[(index + 1) % poly.length]
    return segmentsCross(x1, y1, x2, y2, point.x, point.y, next.x, next.y)
  }))
}

function quadraticPoints(a: P2, c: P2, b: P2): P2[] {
  const pts: P2[] = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    const u = 1 - t
    pts.push({
      x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
      y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    })
  }
  return pts
}

export function overlappingTexts(svg: string): [string, string][] {
  const boxes = textBoxes(svg)
  const hits: [string, string][] = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      const gap = 0.4
      const hit =
        a.x + a.w + gap > b.x &&
        b.x + b.w + gap > a.x &&
        a.y + a.h + gap > b.y &&
        b.y + b.h + gap > a.y
      if (hit) hits.push([a.text, b.text])
    }
  }
  return hits
}

function n(v: number): string {
  if (!Number.isFinite(v)) return "0"
  return (Math.round(v * 100) / 100).toString()
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
