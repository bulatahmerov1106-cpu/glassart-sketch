export type FormId = "corner-swing" | "inline-sliding" | "walk-in"
export type Role = "door" | "fixed"
export type HingeSide = "wall" | "corner"
export type Swing = "out" | "in"
export type Side = "left" | "right"
export type SlideDirection = "left" | "right" | "apart"
export type BarAngle = 90 | 45 | 180
export type Finish = "chrome" | "black" | "gold" | "satin" | "white"
export type Tint = "clear" | "ultra-clear" | "bronze" | "graphite" | "frosted"
export type HandleType = "none" | "bar" | "knob" | "square"
export type Thickness = 6 | 8 | 10

export type Leaf = {
  role: Role
  hingeSide: HingeSide
  swing: Swing
  barAngle: BarAngle | null
  barLengthMm: number
}

export type Panel = {
  role: Role
  widthMm: number
}

/** Входной JSON эскиза. Все пять примеров имеют эту форму. */
export type Sketch = {
  id?: string
  form: FormId
  widthMm: number
  depthMm: number
  heightMm: number
  corner: { front: Leaf; side: Leaf }
  sliding: {
    movingCount: 1 | 2
    position: "side" | "centre"
    doorSide: Side
    slideDirection: SlideDirection
    panels: Panel[]
    barAngle: BarAngle | null
    barLengthMm: number
  }
  walkIn: {
    wallSide: Side
    barAngle: BarAngle
    barLengthMm: number
  }
  finish: Finish
  handle: { type: HandleType; lengthMm: number }
  glass: { thicknessMm: Thickness; tint: Tint }
}
