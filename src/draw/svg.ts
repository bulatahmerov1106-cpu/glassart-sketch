import { projection, scaleSeries, sheet, style } from "@/config"
import { resolve, slidingOverall, type Model, type V3 } from "@/domain/resolve"
import type { Sketch } from "@/domain/types"

type P2 = { x: number; y: number }

const RAD = (projection.angleDeg * Math.PI) / 180
const COS = Math.cos(RAD)
const SIN = Math.sin(RAD)

export function renderSheet(sketch: Sketch): string {
  const model = resolve(sketch)
  const rawPts = collect(model)
  const projected = rawPts.map((p) => raw(p, model.depthSign))
  const minX = Math.min(...projected.map((p) => p.x))
  const maxX = Math.max(...projected.map((p) => p.x))
  const minY = Math.min(...projected.map((p) => p.y))
  const maxY = Math.max(...projected.map((p) => p.y))
  const area = { x0: 32, y0: 36, x1: sheet.widthMm - 32, y1: 248 }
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

  const parts: string[] = []
  parts.push(frame())
  parts.push(header(sketch))

  for (const wall of model.walls) parts.push(hatch(wall.map(svgP)))
  if (model.profile) parts.push(profileStrip(svgP(model.profile.a), svgP(model.profile.b)))

  const returns = model.panes.filter((p) => p.role === "return")
  const fronts = model.panes.filter((p) => p.role === "front" && p.kind !== "sliding")
  const moving = model.panes.filter((p) => p.kind === "sliding")
  for (const pane of returns) parts.push(paneFaces(pane, model, svgP, true))
  for (const pane of fronts) parts.push(paneFaces(pane, model, svgP, false))
  for (const pane of moving) parts.push(paneFaces(pane, model, svgP, false))
  if (model.joint) {
    const a = svgP(model.joint.a)
    const b = svgP(model.joint.b)
    parts.push(`<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="${style.jointStroke}" data-part="joint"/>`)
  }
  if (model.uProfile) parts.push(channel(svgP(model.uProfile.a), svgP(model.uProfile.b), "u-profile"))
  for (const alt of model.altBottom) {
    const a = svgP(alt.seg.a)
    const b = svgP(alt.seg.b)
    parts.push(`<line data-part="${alt.kind}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.edge}" stroke-width="0.7"/>`)
    parts.push(text((a.x + b.x) / 2, (a.y + b.y) / 2 + 3.2, alt.kind === "101-A" ? "101-А" : "101-2", 6.2, style.muted))
  }
  if (model.track) {
    const a = svgP(model.track.a)
    const b = svgP(model.track.b)
    parts.push(`<line data-part="track" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.bar}" stroke-width="${style.barStroke}" stroke-linecap="butt"/>`)
  }
  for (const roller of model.rollers) {
    const p = svgP(roller)
    parts.push(`<circle data-part="roller" cx="${n(p.x)}" cy="${n(p.y)}" r="2.1" fill="${style.barDark}" stroke="${style.edge}" stroke-width="0.2"/>`)
  }
  for (const seal of model.seals) {
    const a = svgP(seal.a)
    const b = svgP(seal.b)
    parts.push(`<line data-part="seal" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.accent2}" stroke-width="0.45" stroke-dasharray="1.2 0.8"/>`)
  }

  for (const hinge of model.hinges) {
    const p = svgP(hinge)
    parts.push(
      `<rect data-part="hinge" data-x="${n(hinge.x)}" data-y="${n(hinge.y)}" data-z="${n(hinge.z)}" x="${n(p.x - style.hingePaper.w / 2)}" y="${n(p.y - style.hingePaper.h / 2)}" width="${style.hingePaper.w}" height="${style.hingePaper.h}" fill="#3A3A3A" stroke="#1A1A1A" stroke-width="0.18"/>`,
    )
  }

  if (model.handle?.type === "knob") {
    for (const at of model.handle.at) {
      const p = svgP(at)
      parts.push(`<circle data-part="handle" data-type="knob" cx="${n(p.x)}" cy="${n(p.y)}" r="4.2" fill="#F7F7F7" stroke="${style.handle}" stroke-width="0.45"/>`)
    }
  }
  for (const grip of model.grips) {
    const a = svgP(grip.a)
    const b = svgP(grip.b)
    parts.push(`<line data-part="handle" data-type="bar" data-length="${model.handle && model.handle.type !== "knob" ? model.handle.length : ""}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.handle}" stroke-width="${style.handleStroke}" stroke-linecap="butt"/>`)
    for (const end of [grip.a, grip.b]) {
      const glass = { ...end, y: 0 }
      const g = svgP(glass)
      const e = svgP(end)
      parts.push(`<line x1="${n(g.x)}" y1="${n(g.y)}" x2="${n(e.x)}" y2="${n(e.y)}" stroke="${style.handle}" stroke-width="1.15"/>`)
      parts.push(`<circle cx="${n(e.x)}" cy="${n(e.y)}" r="0.9" fill="${style.handle}"/>`)
    }
  }

  if (model.swingArrow) {
    const a = svgP(model.swingArrow.from)
    const b = svgP(model.swingArrow.to)
    const mid = svgP(model.swingArrow.labelAt)
    const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 7 }
    parts.push(
      `<path data-part="opening" d="M ${n(a.x)} ${n(a.y)} Q ${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}" fill="none" stroke="${style.accent}" stroke-width="0.42"/>`,
    )
    parts.push(arrowHead(b, { x: b.x - c.x, y: b.y - c.y }, style.accent))
    parts.push(text(mid.x, mid.y, model.swingArrow.label, 7.4, style.accent))
  }
  for (const arrow of model.slideArrows) {
    const a = svgP(arrow.a)
    const b = svgP(arrow.b)
    parts.push(`<line data-part="slide-arrow" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.accent}" stroke-width="0.42"/>`)
    parts.push(arrowHead(b, { x: b.x - a.x, y: b.y - a.y }, style.accent))
  }

  for (const bar of model.bars) {
    const a = svgP(bar.a)
    const b = svgP(bar.b)
    parts.push(
      `<line data-part="bar" data-ax="${n(bar.a.x)}" data-ay="${n(bar.a.y)}" data-az="${n(bar.a.z)}" data-bx="${n(bar.b.x)}" data-by="${n(bar.b.y)}" data-bz="${n(bar.b.z)}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${style.bar}" stroke-width="${style.barStroke}" stroke-linecap="butt"/>`,
    )
  }
  for (const fit of model.fittings) {
    const p = svgP(fit.at)
    parts.push(
      `<rect data-part="fitting" data-x="${n(fit.at.x)}" data-y="${n(fit.at.y)}" data-z="${n(fit.at.z)}" x="${n(p.x - fit.size / 2)}" y="${n(p.y - fit.size / 2)}" width="${fit.size}" height="${fit.size}" fill="${style.barDark}" stroke="#1A1A1A" stroke-width="0.2"/>`,
    )
    if (fit.label) {
      const dx = fit.labelAt === "side" ? -14 : 0
      const dy = fit.labelAt === "below" ? 8 : fit.labelAt === "side" ? 11 : 7
      parts.push(text(p.x + dx, p.y + dy, fit.label, 6.8, style.barDark))
    }
  }
  if (model.cornerJoint) {
    const p = svgP(model.cornerJoint)
    const s = style.cornerFittingPaper
    parts.push(
      `<rect data-part="corner-joint" data-x="${n(model.cornerJoint.x)}" data-y="${n(model.cornerJoint.y)}" data-z="${n(model.cornerJoint.z)}" x="${n(p.x - s / 2)}" y="${n(p.y - s / 2)}" width="${s}" height="${s}" fill="${style.barDark}" stroke="#1A1A1A" stroke-width="0.22"/>`,
    )
  }

  for (const pane of model.panes) {
    const p = svgP(pane.labelAt)
    parts.push(text(p.x, p.y, pane.label, 9, style.accent2, `data-part="panel-label"`))
  }
  for (const extra of model.extraLabels) {
    const p = svgP(extra.at)
    const dy = extra.dy ?? 0
    parts.push(text(p.x, p.y - dy, extra.text, 8, style.barDark, `data-part="label"`))
  }
  for (const dim of model.dims) {
    parts.push(dimension(svgP(dim.a), svgP(dim.b), dim.text, dim.offset))
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" data-part="sheet" data-layout="${sketch.layout}" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" width="100%" height="100%" font-family="Liberation Sans, Arial, sans-serif">
  <rect width="${sheet.widthMm}" height="${sheet.heightMm}" fill="#ffffff"/>
  <defs>
    <pattern id="hatch" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="2.6" stroke="${style.wallEdge}" stroke-width="0.32"/>
    </pattern>
  </defs>
  ${parts.join("\n  ")}
</svg>`
}

function chooseScale(sketch: Sketch, worldW: number, worldH: number, availW: number, availH: number): number {
  const given = sketch.sheet?.scale
  if (typeof given === "number" && given > 0) return 1 / given
  const fit = Math.min(availW / Math.max(worldW, 1), availH / Math.max(worldH, 1))
  const denom = 1 / fit
  const picked = scaleSeries.find((item) => item >= denom - 0.05) ?? scaleSeries[scaleSeries.length - 1]
  return 1 / picked
}

function raw(p: V3, depthSign: -1 | 1): P2 {
  return {
    x: p.x + depthSign * projection.k * p.y * COS,
    y: p.z + projection.k * p.y * SIN,
  }
}

function collect(model: Model): V3[] {
  const pts: V3[] = []
  for (const wall of model.walls) pts.push(...wall)
  for (const pane of model.panes) {
    pts.push(pane.a, pane.b, { ...pane.a, z: model.height }, { ...pane.b, z: model.height })
  }
  for (const bar of model.bars) pts.push(bar.a, bar.b)
  for (const fit of model.fittings) pts.push(fit.at)
  return pts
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
  else title += ` Раздвижная в линию   ·   ${slidingOverall(sketch) ?? 0}×${sketch.height}`
  const sub = `Фронтальная косоугольная (кабинетная) проекция   ·   сокращение глубины 1:2   ·   размеры по стеклу, мм   ·   принято: стекло ${sketch.glass.thickness} мм`
  return `${text(sheet.widthMm / 2, 13.2, title, style.titlePt, style.frameColor, `font-weight="700"`)}
  ${text(sheet.widthMm / 2, 18.4, sub, style.subtitlePt, style.muted)}
  <line x1="12" y1="21.6" x2="${sheet.widthMm - 12}" y2="21.6" stroke="${style.frameColor}" stroke-width="${style.ruleStroke}"/>`
}

function paneFaces(pane: Model["panes"][number], model: Model, svgP: (v: V3) => P2, isReturn: boolean): string {
  const h = model.height
  const t = style.thicknessVisualMm
  const face = [pane.a, pane.b, { ...pane.b, z: h }, { ...pane.a, z: h }].map(svgP)
  const fill = pane.kind === "door" || pane.kind === "sliding" ? style.glassDoor : style.glass
  const stroke = pane.kind === "sliding" ? 0.62 : pane.kind === "fixed" && isReturn ? 0.3 : style.doorStroke
  const bits = [poly(face, fill, style.edge, stroke, `data-part="glass" data-kind="${pane.kind}"`)]
  if (isReturn) {
    const sign = model.depthSign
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
    bits.push(poly(edge, style.glassEdge, style.edge, 0.28))
    bits.push(poly(top, style.glassTop, style.edge, 0.28))
  }
  return bits.join("\n")
}

function profileStrip(a: P2, b: P2): string {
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
  return poly(pts, "#4A545C", "#1A1A1A", 0.25, `data-part="profile"`)
}

function hatch(pts: P2[]): string {
  const points = pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")
  return `<polygon points="${points}" fill="${style.wallFill}" stroke="${style.wallEdge}" stroke-width="${style.wallStroke}" data-part="wall"/>
  <polygon points="${points}" fill="url(#hatch)" stroke="none"/>`
}

function channel(a: P2, b: P2, part: string): string {
  const y = a.y
  return `<line data-part="${part}" x1="${n(a.x)}" y1="${n(y)}" x2="${n(b.x)}" y2="${n(y)}" stroke="${style.bar}" stroke-width="1.3"/>
  <line x1="${n(a.x)}" y1="${n(y + 2.4)}" x2="${n(b.x)}" y2="${n(y + 2.4)}" stroke="${style.bar}" stroke-width="0.7"/>
  <line x1="${n(a.x)}" y1="${n(y)}" x2="${n(a.x)}" y2="${n(y + 2.4)}" stroke="${style.bar}" stroke-width="0.7"/>
  <line x1="${n(b.x)}" y1="${n(y)}" x2="${n(b.x)}" y2="${n(y + 2.4)}" stroke="${style.bar}" stroke-width="0.7"/>`
}

function dimension(aSvg: P2, bSvg: P2, label: string, offset: number): string {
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
  const shift = (p: P2, k: number): P2 => down({ x: p.x + nx * k, y: p.y + ny * k })
  const a2 = shift(a, offset)
  const b2 = shift(b, offset)
  const sign = offset >= 0 ? 1 : -1
  const a1 = shift(a, sign * 0.7)
  const b1 = shift(b, sign * 0.7)
  const a3 = shift(a, offset + sign * 1.4)
  const b3 = shift(b, offset + sign * 1.4)
  const mid = shift({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, offset)
  const dir = { x: b2.x - a2.x, y: b2.y - a2.y }
  return `<g data-part="dim" data-value="${label}">
    <line x1="${n(a1.x)}" y1="${n(a1.y)}" x2="${n(a3.x)}" y2="${n(a3.y)}" stroke="${style.dim}" stroke-width="0.13"/>
    <line x1="${n(b1.x)}" y1="${n(b1.y)}" x2="${n(b3.x)}" y2="${n(b3.y)}" stroke="${style.dim}" stroke-width="0.13"/>
    <line x1="${n(a2.x)}" y1="${n(a2.y)}" x2="${n(b2.x)}" y2="${n(b2.y)}" stroke="${style.dim}" stroke-width="0.18"/>
    ${arrowHead(a2, { x: -dir.x, y: -dir.y }, style.dim)}
    ${arrowHead(b2, dir, style.dim)}
    ${text(mid.x, mid.y, label, label.length > 3 ? 8.4 : 9, style.dim)}
  </g>`
}

function arrowHead(tip: P2, dir: P2, color: string): string {
  const len = Math.hypot(dir.x, dir.y) || 1
  const ux = dir.x / len
  const uy = dir.y / len
  const s = 2.15
  const w = 1.15
  const bx = tip.x - ux * s
  const by = tip.y - uy * s
  const p2 = { x: bx + -uy * w, y: by + ux * w }
  const p3 = { x: bx - -uy * w, y: by - ux * w }
  return `<polygon points="${n(tip.x)},${n(tip.y)} ${n(p2.x)},${n(p2.y)} ${n(p3.x)},${n(p3.y)}" fill="${color}" stroke="${color}"/>`
}

function poly(pts: P2[], fill: string, stroke: string, sw: number, extra = ""): string {
  return `<polygon points="${pts.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="miter" ${extra}/>`
}

function text(x: number, y: number, value: string, sizePt: number, color: string, extra = ""): string {
  const mm = sizePt * 0.3528
  const width = Math.max(value.length, 1) * mm * 0.56
  const height = mm * 1.2
  return `<text x="${n(x)}" y="${n(y)}" font-size="${n(mm)}" fill="${color}" text-anchor="middle" dominant-baseline="middle" data-text="1" data-box-w="${n(width)}" data-box-h="${n(height)}" ${extra}>${esc(value)}</text>`
}

export type TextBox = { text: string; x: number; y: number; w: number; h: number }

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
    boxes.push({ text: label, x: x - w / 2, y: y - h / 2, w, h })
  }
  return boxes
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
