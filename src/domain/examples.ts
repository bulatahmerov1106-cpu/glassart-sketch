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
  handle: { type: "horizontal", length: 470, edge_offset: 40, center_height: 1025 },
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
  handle: { type: "horizontal", length: 470, edge_offset: 40, center_height: 1025 },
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
    position: "side",
    fixed_side: "left",
    opening: 600,
    overlap_mm: 40,
    direction: "left",
    system: "prado_500",
    kit: "prado_510",
    bottom_u_profile: true,
    seals: { outer_212: true, inner_215: true },
  },
  handle: { type: "knob", center_height: "mid" },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Раздвижная, 1 створка по центру, схема №25. */
export const exampleSlideCenter: Sketch = {
  schema_version: "1.3",
  layout: "slide_line",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: {
    panels: [
      { kind: "fixed", width: 500 },
      { kind: "fixed", width: 500 },
    ],
    wall_left: true,
    wall_right: true,
  },
  slide: {
    moving_count: 1,
    position: "center",
    opening: 800,
    overlap_mm: 40,
    direction: "left",
    system: "prado_500",
    kit: "prado_510",
    bottom_u_profile: true,
    seals: { outer_212: true, inner_215: true },
  },
  handle: { type: "knob", center_height: "mid" },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

/** Раздвижная, 2 створки навстречу. */
export const exampleSlideTwo: Sketch = {
  schema_version: "1.3",
  layout: "slide_line",
  height: 2000,
  glass: { thickness: 8, type: "clear" },
  hardware: { color: "PC" },
  front: { panels: [], wall_left: true, wall_right: true },
  slide: {
    moving_count: 2,
    opening: 1200,
    shares: "equal",
    overlap_mm: 40,
    direction: "inward",
    system: "prado_500",
    kit: "prado_510",
    bottom_u_profile: true,
    seals: { outer_212: true, inner_215: true },
  },
  handle: { type: "knob", center_height: "mid" },
  bar: { mode: "none" },
  sheet: { format: "A4", orientation: "portrait", scale: "auto" },
}

export const examples: { id: string; title: string; sketch: Sketch }[] = [
  { id: "g90-970", title: "Г-образная 970×970", sketch: exampleL970 },
  { id: "g90-1200x900", title: "Г-образная 1200×900, зеркало", sketch: exampleLMirror },
  { id: "walkin-620", title: "Walk-in 620×2085", sketch: exampleWalk },
  { id: "slide-side", title: "Раздвижная, створка сбоку", sketch: exampleSlideSide },
  { id: "slide-center", title: "Раздвижная, створка по центру", sketch: exampleSlideCenter },
  { id: "slide-two", title: "Раздвижная, две створки", sketch: exampleSlideTwo },
]

export function exampleById(id: string): Sketch | undefined {
  const found = examples.find((item) => item.id === id)
  return found ? structuredClone(found.sketch) : undefined
}

export function defaultSketch(): Sketch {
  return structuredClone(exampleL970)
}
