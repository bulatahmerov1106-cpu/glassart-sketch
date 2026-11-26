export type Layout = "L" | "slide_line" | "walkin"
export type PanelKind = "door" | "fixed"
export type HingesCount = "auto" | number
export type BarMode = "none" | "wall_90" | "wall_45" | "along_180"
export type HandleType = "knob" | "horizontal" | "vertical"
export type Side = "left" | "right"

export type Panel = {
  kind: PanelKind
  width: number
  swing?: { hinge_edge: Side; direction: "out" | "in"; angle: 90 | 180 }
}

/** Входной JSON ТЗ v1.3. Ширину стекла раздвижной створки не передают. */
export type Sketch = {
  schema_version: "1.3"
  layout: Layout
  return_side?: Side
  height: number
  glass: { thickness: number; type: string }
  hardware: { color: string }
  front: {
    panels: Panel[]
    wall_free_end?: boolean
    wall_left?: boolean
    wall_right?: boolean
    wall_fixing?: "profile" | "clips"
  }
  return?: {
    panels: Panel[]
    wall_far?: boolean
  }
  slide?: {
    moving_count: 1 | 2
    position?: "side" | "center"
    fixed_side?: Side
    /** Глухие по краям при двух створках. */
    fixed_edges?: "none" | "left" | "right" | "both"
    opening: number
    overlap_mm?: number
    shares?: "equal" | [number, number]
    direction: "left" | "right" | "inward"
    system?: string
    kit?: string
    bottom_u_profile?: boolean
    seals?: { outer_212?: boolean; inner_215?: boolean }
  }
  handle?: {
    type: HandleType
    length?: number
    edge_offset?: number
    center_height?: number | "mid"
  }
  hinges_count?: HingesCount
  hinges?: { offset_from_edges?: number }
  bar?: {
    mode: BarMode
    profile?: string
    connectors?: string
    lift_drawing_mm?: number
    from?: string
    wall_distance?: number
  }
  sheet?: { format?: "A4"; orientation?: "portrait" | "landscape"; scale?: number | "auto" }
}
