import type { Sketch } from "@/domain/types"

export type Pt = { x: number; y: number }

const C45 = Math.cos(Math.PI / 4)

export function nicheDepth(sketch: Sketch): number {
  const asked = sketch.bar?.wall_distance
  return asked && asked > 0 ? asked : 400
}

/** Контур душевой в плане. Граница — внутренняя сторона стен. */
export function enclosureOf(sketch: Sketch): { polygon: Pt[]; walls: { a: Pt; b: Pt }[] } {
  if (sketch.layout === "niche") {
    const width = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const depth = nicheDepth(sketch)
    const polygon = [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: depth },
      { x: 0, y: depth },
    ]
    return {
      polygon,
      walls: [
        { a: polygon[0], b: polygon[3] },
        { a: polygon[1], b: polygon[2] },
        { a: polygon[3], b: polygon[2] },
      ],
    }
  }
  if (sketch.layout === "U") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const left = sketch.return?.panels[0]?.width ?? 0
    const right = sketch.right?.panels[0]?.width ?? left
    const polygon = [
      { x: 0, y: 0 },
      { x: front, y: 0 },
      { x: front, y: right },
      { x: 0, y: left },
    ]
    return { polygon, walls: [{ a: polygon[3], b: polygon[2] }] }
  }
  if (sketch.layout === "trapezoid") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const left = sketch.trapezoid?.leftAlong ?? 0
    const right = sketch.trapezoid?.rightAlong ?? left
    const polygon = [
      { x: -left * C45, y: left * C45 },
      { x: 0, y: 0 },
      { x: front, y: 0 },
      { x: front + right * C45, y: right * C45 },
    ]
    return { polygon, walls: [{ a: polygon[0], b: polygon[3] }] }
  }
  if (sketch.layout === "walkin") {
    const width = sketch.front.panels[0]?.width ?? 0
    const depth = sketch.bar?.wall_distance ?? width
    const polygon = [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: depth },
      { x: 0, y: depth },
    ]
    const wallLeft = sketch.front.wall_left !== false
    return {
      polygon,
      walls: [
        { a: wallLeft ? polygon[0] : polygon[1], b: wallLeft ? polygon[3] : polygon[2] },
        { a: polygon[3], b: polygon[2] },
        { a: wallLeft ? polygon[1] : polygon[0], b: wallLeft ? polygon[2] : polygon[3] },
      ],
    }
  }
  const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
  const depth = sketch.return?.panels[0]?.width ?? sketch.front.panels[0]?.width ?? 0
  const polygon = [
    { x: 0, y: 0 },
    { x: front, y: 0 },
    { x: front, y: depth },
    { x: 0, y: depth },
  ]
  return {
    polygon,
    walls: [
      { a: polygon[1], b: polygon[2] },
      { a: polygon[0], b: polygon[3] },
      { a: polygon[3], b: polygon[2] },
    ],
  }
}

export function insideEnclosure(point: Pt, polygon: Pt[], eps = 2): boolean {
  if (polygon.length < 3) return false
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    if (distanceToSegment(point, a, b) <= eps) return true
  }
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    const cross = (b.y > point.y) !== (a.y > point.y) && point.x < ((a.x - b.x) * (point.y - b.y)) / (a.y - b.y || 1e-9) + b.x
    if (cross) inside = !inside
  }
  return inside
}

export function rayHit(origin: Pt, dir: Pt, segments: { a: Pt; b: Pt }[], minT = 12): Pt | null {
  const len = Math.hypot(dir.x, dir.y) || 1
  const dx = dir.x / len
  const dy = dir.y / len
  let best = Infinity
  let point: Pt | null = null
  for (const seg of segments) {
    const rx = seg.b.x - seg.a.x
    const ry = seg.b.y - seg.a.y
    const den = dx * ry - dy * rx
    if (Math.abs(den) < 1e-8) continue
    const t = ((seg.a.x - origin.x) * ry - (seg.a.y - origin.y) * rx) / den
    const u = ((seg.a.x - origin.x) * dy - (seg.a.y - origin.y) * dx) / den
    if (t >= minT && u >= -0.02 && u <= 1.02 && t < best) {
      best = t
      point = { x: origin.x + dx * t, y: origin.y + dy * t }
    }
  }
  return point
}

function distanceToSegment(point: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  if (len < 1e-6) return Math.hypot(point.x - a.x, point.y - a.y)
  const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len))
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t))
}
