import type { Sketch } from "@/domain/types"

/** Эталон №1 — Г-образная 970×970, дословно из ТЗ §6.4. */
export const exampleL970: Sketch = {
  schema_version: "1.3",
  layout: "L",
  return_side: "left",
  height: 2050,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "door", width: 600, swing: { hinge_edge: "left", direction: "out", angle: 90 } },
      { kind: "fixed", width: 370 },
    ],
    wall_free_end: true,
  },
  return: { panels: [{ kind: "fixed", width: 970 }], wall_far: true },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  hinges: { offset_from_edges: 300 },
  bar: { mode: "along_180", profile: "round_d19", connectors: "center_of_fixed", lift_drawing_mm: 50 },
  sheet: { format: "A4", orientation: "portrait", scale: 12 },
}

/** Эталон №2 — зеркальная Г 1200×900, по описанию ТЗ §6.4. */
export const exampleLMirror: Sketch = {
  schema_version: "1.3",
  layout: "L",
  return_side: "right",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "fixed", width: 600 },
      { kind: "door", width: 600, swing: { hinge_edge: "right", direction: "out", angle: 90 } },
    ],
    wall_free_end: true,
  },
  return: { panels: [{ kind: "fixed", width: 900 }], wall_far: true },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  hinges: { offset_from_edges: 300 },
  bar: { mode: "along_180", profile: "round_d19", connectors: "center_of_fixed", lift_drawing_mm: 50 },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Эталон №3 — walk-in 620×2085, штанга 90°. */
export const exampleWalk: Sketch = {
  schema_version: "1.3",
  layout: "walkin",
  height: 2085,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [{ kind: "fixed", width: 620 }],
    wall_left: true,
    wall_right: false,
    wall_fixing: "profile",
  },
  bar: { mode: "wall_90", profile: "round_d19", from: "free_top_corner", wall_distance: 800 },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Раздвижная, 1 створка сбоку, схема №24. */
export const exampleSlideSide: Sketch = {
  schema_version: "1.3",
  layout: "slide_line",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [{ kind: "fixed", width: 600 }], wall_left: true, wall_right: true },
  slide: {
    moving_count: 1,
    fixed_side: "left",
    opening: 600,
    overlap_mm: 40,
    direction: "left",
    system: "prado_500",
    kit: "prado_510",
    bottom_u_profile: true,
    seals: { outer_212: true, inner_215: true },
  },
  handle: { type: "knob", edge_offset: 60, center_height: 1000 },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Та же схема №24, дверь слева, глухая справа. */
export const exampleSlideDoorLeft: Sketch = {
  schema_version: "1.3",
  layout: "slide_line",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [{ kind: "fixed", width: 600 }], wall_left: true, wall_right: true },
  slide: {
    moving_count: 1,
    fixed_side: "right",
    opening: 600,
    overlap_mm: 40,
    direction: "right",
    system: "prado_500",
    kit: "prado_510",
    bottom_u_profile: true,
    seals: { outer_212: true, inner_215: true },
  },
  handle: { type: "knob", edge_offset: 60, center_height: 1000 },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Угловая раздвижная: глухие у стен, двери сходятся в углу. */
export const exampleCorner900: Sketch = {
  schema_version: "1.3",
  layout: "corner_slide",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [{ kind: "fixed", width: 900 }], wall_left: false, wall_right: true },
  return: { panels: [{ kind: "fixed", width: 900 }], wall_far: true },
  corner: { bottom_u_profile: true, frontFixed: 450, frontDoor: 490, sideFixed: 450, sideDoor: 490 },
  handle: { type: "knob", center_height: 1000 },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

const swing = (hinge: "left" | "right", angle: 90 | 135 | 180) => ({ hinge_edge: hinge, direction: "out" as const, angle })

export const exampleNicheSide: Sketch = {
  schema_version: "1.3",
  layout: "niche",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "door", width: 600, swing: swing("left", 90) },
      { kind: "fixed", width: 400 },
    ],
    wall_left: true,
    wall_right: true,
  },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "wall_90", wall_distance: 900 },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleNicheCenter: Sketch = {
  schema_version: "1.3",
  layout: "niche",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "fixed", width: 300 },
      { kind: "door", width: 600, swing: swing("left", 180) },
      { kind: "fixed", width: 300 },
    ],
    wall_left: true,
    wall_right: true,
  },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "stabilizer" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleUCenter: Sketch = {
  schema_version: "1.3",
  layout: "U",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "fixed", width: 300 },
      { kind: "door", width: 600, swing: swing("left", 180) },
      { kind: "fixed", width: 300 },
    ],
    wall_left: false,
    wall_right: false,
  },
  return: { panels: [{ kind: "fixed", width: 900 }], wall_far: true },
  right: { panels: [{ kind: "fixed", width: 900 }] },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "along_180" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleULeft: Sketch = {
  schema_version: "1.3",
  layout: "U",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "door", width: 700, swing: swing("left", 90) },
      { kind: "fixed", width: 500 },
    ],
    wall_left: false,
    wall_right: false,
  },
  return: { panels: [{ kind: "fixed", width: 800 }], wall_far: true },
  right: { panels: [{ kind: "fixed", width: 800 }] },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "stabilizer" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleTrapFull: Sketch = {
  schema_version: "1.3",
  layout: "trapezoid",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [{ kind: "door", width: 700, swing: swing("left", 135) }], wall_left: false, wall_right: false },
  trapezoid: { leftAlong: 800, rightAlong: 800 },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "wall_90" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleTrapSplit: Sketch = {
  schema_version: "1.3",
  layout: "trapezoid",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "door", width: 600, swing: swing("left", 135) },
      { kind: "fixed", width: 250 },
    ],
    wall_left: false,
    wall_right: false,
  },
  trapezoid: { leftAlong: 900, rightAlong: 700 },
  handle: { type: "horizontal", length: 470, center_height: 1025 },
  hinges_count: "auto",
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const exampleCornerWide: Sketch = {
  schema_version: "1.3",
  layout: "corner_slide",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [{ kind: "fixed", width: 1100 }], wall_left: false, wall_right: true },
  return: { panels: [{ kind: "fixed", width: 800 }], wall_far: true },
  corner: { bottom_u_profile: true, frontFixed: 550, frontDoor: 590, sideFixed: 400, sideDoor: 440 },
  handle: { type: "knob", center_height: 1000 },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const examples: { id: string; title: string; sketch: Sketch }[] = [
  { id: "g90-970", title: "Г-образная 970×970", sketch: exampleL970 },
  { id: "g90-1200x900", title: "Г-образная 1200×900, зеркало", sketch: exampleLMirror },
  { id: "walkin-620", title: "Walk-in 620×2085", sketch: exampleWalk },
  { id: "slide-side", title: "Раздвижная, дверь справа", sketch: exampleSlideSide },
  { id: "slide-door-left", title: "Раздвижная, дверь слева", sketch: exampleSlideDoorLeft },
  { id: "corner-900", title: "Раздвижная Г-образная 900×900", sketch: exampleCorner900 },
  { id: "corner-1100", title: "Раздвижная Г-образная 1100×800", sketch: exampleCornerWide },
  { id: "niche-side", title: "Прямая, дверь и глухое", sketch: exampleNicheSide },
  { id: "niche-center", title: "Прямая, дверь между глухими", sketch: exampleNicheCenter },
  { id: "u-1200", title: "П-образная 1200×900×900", sketch: exampleUCenter },
  { id: "u-left", title: "П-образная, дверь у угла", sketch: exampleULeft },
  { id: "trap-700", title: "Трапеция, дверь на фронте", sketch: exampleTrapFull },
  { id: "trap-split", title: "Трапеция, дверь и глухое", sketch: exampleTrapSplit },
]

export function exampleById(id: string): Sketch | undefined {
  const found = examples.find((item) => item.id === id)
  return found ? structuredClone(found.sketch) : undefined
}

export function defaultSketch(): Sketch {
  return structuredClone(exampleL970)
}
