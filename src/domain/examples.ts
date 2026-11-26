import { autoPanels } from "@/domain/panels"
import type { Leaf, Sketch } from "@/domain/types"

function door(): Leaf {
  return { role: "door", hingeSide: "wall", swing: "out", barAngle: null, barLengthMm: 450 }
}

function fixed(angle: 90 | 45 | 180 | null = 90, barLengthMm = 450): Leaf {
  return { role: "fixed", hingeSide: "wall", swing: "out", barAngle: angle, barLengthMm }
}

function sketch(partial: Sketch): Sketch {
  const panels = partial.sliding.panels.length ? partial.sliding.panels : autoPanels(partial)
  return { ...partial, sliding: { ...partial.sliding, panels } }
}

const slidingBase: Sketch["sliding"] = {
  movingCount: 1,
  position: "side",
  doorSide: "left",
  slideDirection: "left",
  panels: [],
  barAngle: null,
  barLengthMm: 450,
}

const walkBase: Sketch["walkIn"] = {
  wallSide: "left",
  barAngle: 90,
  barLengthMm: 450,
}

/** Нормативный пример: Г-образная 970×970, высота 2050. */
export const referenceSketch: Sketch = sketch({
  id: "g90-970",
  form: "corner-swing",
  widthMm: 970,
  depthMm: 970,
  heightMm: 2050,
  corner: { front: door(), side: fixed(90, 970) },
  sliding: slidingBase,
  walkIn: walkBase,
  finish: "chrome",
  handle: { type: "bar", lengthMm: 400 },
  glass: { thicknessMm: 8, tint: "clear" },
})

export const examples: { id: string; title: string; sketch: Sketch }[] = [
  { id: "g90-970", title: "Г-образная 970×970", sketch: referenceSketch },
  {
    id: "slide-1-side",
    title: "Раздвижная, 1 створка сбоку",
    sketch: sketch({
      id: "slide-1-side",
      form: "inline-sliding",
      widthMm: 1400,
      depthMm: 900,
      heightMm: 2000,
      corner: { front: door(), side: fixed() },
      sliding: { ...slidingBase, movingCount: 1, position: "side", doorSide: "left" },
      walkIn: walkBase,
      finish: "chrome",
      handle: { type: "knob", lengthMm: 400 },
      glass: { thicknessMm: 8, tint: "clear" },
    }),
  },
  {
    id: "slide-2-centre",
    title: "Раздвижная, 2 створки по центру",
    sketch: sketch({
      id: "slide-2-centre",
      form: "inline-sliding",
      widthMm: 1700,
      depthMm: 900,
      heightMm: 2000,
      corner: { front: door(), side: fixed() },
      sliding: {
        ...slidingBase,
        movingCount: 2,
        position: "centre",
        slideDirection: "apart",
      },
      walkIn: walkBase,
      finish: "black",
      handle: { type: "bar", lengthMm: 300 },
      glass: { thicknessMm: 8, tint: "clear" },
    }),
  },
  {
    id: "slide-1-centre",
    title: "Раздвижная, 1 створка по центру",
    sketch: sketch({
      id: "slide-1-centre",
      form: "inline-sliding",
      widthMm: 1500,
      depthMm: 900,
      heightMm: 2100,
      corner: { front: door(), side: fixed() },
      sliding: {
        ...slidingBase,
        movingCount: 1,
        position: "centre",
        slideDirection: "left",
      },
      walkIn: walkBase,
      finish: "satin",
      handle: { type: "bar", lengthMm: 350 },
      glass: { thicknessMm: 6, tint: "graphite" },
    }),
  },
  {
    id: "walkin-620",
    title: "Открытая панель 620×2085",
    sketch: sketch({
      id: "walkin-620",
      form: "walk-in",
      widthMm: 620,
      depthMm: 900,
      heightMm: 2085,
      corner: { front: door(), side: fixed() },
      sliding: slidingBase,
      walkIn: { wallSide: "left", barAngle: 90, barLengthMm: 450 },
      finish: "chrome",
      handle: { type: "none", lengthMm: 400 },
      glass: { thicknessMm: 8, tint: "clear" },
    }),
  },
]

export function defaultSketch(): Sketch {
  return structuredClone(referenceSketch)
}

export function exampleById(id: string): Sketch | undefined {
  const found = examples.find((e) => e.id === id)
  return found ? structuredClone(found.sketch) : undefined
}
