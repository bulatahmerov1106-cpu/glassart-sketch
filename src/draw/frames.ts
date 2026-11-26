import { hardware } from "@/config"
import { autoPanels } from "@/domain/panels"
import type { BarAngle, Role, Side, Sketch, Swing } from "@/domain/types"
import { add3, norm3, sub3, v3, type Vec3 } from "@/draw/vec"

export type Frame = {
  role: Role
  /** Точка пола у стены. */
  wall: Vec3
  /** Точка пола свободной кромки. */
  free: Vec3
  /** Горизонтальная нормаль полотна: куда уходит штанга под 90°. */
  normal: Vec3
  /** Куда створка открывается «наружу». */
  outward: Vec3
  /** Куда растёт толщина стекла. */
  thickness: Vec3
  hingeSide: "wall" | "corner" | null
  swing: Swing | null
  barAngle: BarAngle | null
  barLengthMm: number
  widthMm: number
  /** Сдвиг к зрителю для подвижной створки. Отрицательный Z. */
  zShift: number
  /** С какой стороны ручка. */
  handleAt: "free" | "wall" | "center"
}

const UP = v3(0, 1, 0)

export function up(): Vec3 {
  return UP
}

function leaf(partial: Omit<Frame, "widthMm" | "zShift"> & { widthMm?: number; zShift?: number }): Frame {
  const widthMm = partial.widthMm ?? Math.hypot(partial.free.x - partial.wall.x, partial.free.z - partial.wall.z)
  return { zShift: 0, widthMm, ...partial }
}

export function framesOf(sketch: Sketch): Frame[] {
  if (sketch.form === "corner-swing") return cornerFrames(sketch)
  if (sketch.form === "inline-sliding") return slidingFrames(sketch)
  return walkInFrames(sketch)
}

function cornerFrames(sketch: Sketch): Frame[] {
  const { widthMm: w, depthMm: d, corner } = sketch
  const front = corner.front
  const side = corner.side
  return [
    leaf({
      role: side.role,
      wall: v3(0, 0, d),
      free: v3(0, 0, 0),
      normal: v3(1, 0, 0),
      outward: v3(-1, 0, 0),
      thickness: v3(1, 0, 0),
      hingeSide: side.role === "door" ? side.hingeSide : null,
      swing: side.role === "door" ? side.swing : null,
      barAngle: side.role === "fixed" ? side.barAngle : null,
      barLengthMm: side.barLengthMm,
      handleAt: side.hingeSide === "wall" ? "free" : "wall",
    }),
    leaf({
      role: front.role,
      wall: v3(w, 0, 0),
      free: v3(0, 0, 0),
      normal: v3(0, 0, 1),
      outward: v3(0, 0, -1),
      thickness: v3(0, 0, 1),
      hingeSide: front.role === "door" ? front.hingeSide : null,
      swing: front.role === "door" ? front.swing : null,
      barAngle: front.role === "fixed" ? front.barAngle : null,
      barLengthMm: front.barLengthMm,
      handleAt: front.hingeSide === "wall" ? "free" : "wall",
    }),
  ]
}

function slidingFrames(sketch: Sketch): Frame[] {
  const panels = sketch.sliding.panels.length ? sketch.sliding.panels : autoPanels(sketch)
  let cursor = 0
  return panels.map((panel, index) => {
    const x0 = cursor
    const x1 = cursor + panel.widthMm
    cursor = x1
    const left = panels[index - 1]?.role
    const right = panels[index + 1]?.role
    const atLeft = index === 0
    const atRight = index === panels.length - 1
    const overlap = hardware.slideOverlapMm

    let span0 = x0
    let span1 = x1
    if (panel.role === "door") {
      if (left === "fixed") span0 -= overlap
      if (right === "fixed") span1 += overlap
    }

    let wallX = span0
    let freeX = span1
    let handleAt: Frame["handleAt"] = "free"

    if (panel.role === "fixed") {
      if (atRight && !atLeft) {
        wallX = span1
        freeX = span0
      }
    } else {
      const handleX: number | "center" =
        left === "door" && right !== "door"
          ? x0
          : right === "door" && left !== "door"
            ? x1
            : left === "fixed" && right === "fixed"
              ? "center"
              : atLeft
                ? x1
                : atRight
                  ? x0
                  : "center"
      if (handleX === "center") {
        handleAt = "center"
      } else if (handleX === x0) {
        wallX = span1
        freeX = span0
        handleAt = "free"
      } else {
        wallX = span0
        freeX = span1
        handleAt = "free"
      }
    }

    return leaf({
      role: panel.role,
      wall: v3(wallX, 0, 0),
      free: v3(freeX, 0, 0),
      normal: v3(0, 0, 1),
      outward: v3(0, 0, -1),
      thickness: v3(0, 0, 1),
      hingeSide: null,
      swing: null,
      barAngle: panel.role === "fixed" ? sketch.sliding.barAngle : null,
      barLengthMm: sketch.sliding.barLengthMm,
      widthMm: panel.widthMm,
      zShift: panel.role === "door" ? -hardware.slideOffsetMm : 0,
      handleAt,
    })
  })
}

function walkInFrames(sketch: Sketch): Frame[] {
  const w = sketch.widthMm
  const wallSide: Side = sketch.walkIn.wallSide
  const wall = wallSide === "left" ? v3(0, 0, 0) : v3(w, 0, 0)
  const free = wallSide === "left" ? v3(w, 0, 0) : v3(0, 0, 0)
  return [
    leaf({
      role: "fixed",
      wall,
      free,
      normal: v3(0, 0, 1),
      outward: v3(0, 0, -1),
      thickness: v3(0, 0, 1),
      hingeSide: null,
      swing: null,
      barAngle: sketch.walkIn.barAngle,
      barLengthMm: sketch.walkIn.barLengthMm,
      widthMm: w,
      handleAt: "free",
    }),
  ]
}

export type BarSeg = {
  angle: BarAngle
  from: Vec3
  to: Vec3
  dir: Vec3
}

/**
 * Штанга.
 * 90° — от верхнего угла свободной кромки по нормали к стеклу, на длину до стены.
 * 45° — от того же угла по диагонали до плоскости стены, к которой крепится полотно.
 * 180° — вдоль верхней кромки, от стены до свободного края.
 * Ось приподнята над стеклом на barAboveGlassMm.
 */
export function barSegments(frames: Frame[], heightMm: number): BarSeg[] {
  const lift = hardware.barAboveGlassMm
  const out: BarSeg[] = []
  for (const frame of frames) {
    if (frame.role !== "fixed" || frame.barAngle == null) continue
    const u = norm3(sub3(frame.free, frame.wall))
    const y = heightMm + lift
    const wallTop = add3(frame.wall, v3(0, y, 0))
    const freeTop = add3(frame.free, v3(0, y, 0))
    if (frame.barAngle === 180) {
      const dir = u
      out.push({ angle: 180, from: wallTop, to: freeTop, dir })
      continue
    }
    if (frame.barAngle === 90) {
      const dir = norm3(frame.normal)
      out.push({
        angle: 90,
        from: freeTop,
        to: add3(freeTop, mul(dir, frame.barLengthMm)),
        dir,
      })
      continue
    }
    const dir = norm3(sub3(frame.normal, u))
    const denom = dir.x * u.x + dir.y * u.y + dir.z * u.z
    const span = Math.hypot(frame.free.x - frame.wall.x, frame.free.y - frame.wall.y, frame.free.z - frame.wall.z)
    const t = Math.abs(denom) < 1e-6 ? span : -span / denom
    const to = add3(freeTop, mul(dir, t))
    out.push({ angle: 45, from: freeTop, to, dir })
  }
  return out
}

function mul(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s }
}

export function along(frame: Frame): Vec3 {
  return norm3(sub3(frame.free, frame.wall))
}

export function hingePoint(frame: Frame): Vec3 {
  return frame.hingeSide === "corner" ? frame.free : frame.wall
}

export function handlePoint(frame: Frame): Vec3 {
  if (frame.handleAt === "center") {
    return {
      x: (frame.wall.x + frame.free.x) / 2,
      y: 0,
      z: (frame.wall.z + frame.free.z) / 2,
    }
  }
  return frame.handleAt === "wall" ? frame.wall : frame.free
}
