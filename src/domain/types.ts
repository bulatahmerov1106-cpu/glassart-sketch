export type Layout = "L" | "slide_line" | "walkin" | "corner_slide" | "niche" | "U" | "trapezoid"
export type PanelKind = "door" | "fixed"
export type HingesCount = "auto" | number
export type BarMode = "none" | "wall_90" | "wall_45" | "along_180" | "stabilizer"
export type HandleType = "knob" | "horizontal" | "vertical"

/** Одна ручка на конкретном стекле. */
export type HandleSpec = {
  /** Идентификатор стекла из glassChoices. */
  target: string
  type: HandleType
  length?: number
  /** Печатается у ручки, если заполнено. */
  model?: string
  edge_offset?: number
  /** Менеджер ввёл отступ сам. Пока не задано, у распашной горизонтальной планки отступ = длина / 2 + 40. */
  edge_manual?: boolean
  center_height?: number | "mid"
}
export type Side = "left" | "right"

export type Panel = {
  kind: PanelKind
  width: number
  swing?: { hinge_edge: Side; direction: "out" | "in"; angle: 90 | 135 | 180 }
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
  /** Правый бок П-образной. */
  right?: {
    panels: Panel[]
  }
  /** Трапеция: длины вдоль стен. Глубины боковых считаются из угла 135°. */
  trapezoid?: {
    leftAlong: number
    rightAlong: number
  }
  corner?: {
    bottom_u_profile?: boolean
    /** 1 — дверь на одной стороне, 2 — по створке на каждой. Без поля это две двери. */
    doors?: 1 | 2
    /** Сторона единственной двери. */
    doorSide?: "front" | "return"
    /** Явные ширины стёкол угловой раздвижной. Без них считаются из длины стороны. */
    frontFixed?: number
    frontDoor?: number
    sideFixed?: number
    sideDoor?: number
  }
  slide?: {
    /** В линию всегда одна дверь. Две створки и центр в этой версии нет. */
    moving_count: 1
    /** Сторона глухой. Дверь стоит с другой стороны. */
    fixed_side?: Side
    opening: number
    overlap_mm?: number
    /** Куда едет дверь: на глухую. */
    direction: "left" | "right"
    system?: string
    kit?: string
    bottom_u_profile?: boolean
    seals?: { outer_212?: boolean; inner_215?: boolean }
  }
  /** Список ручек. Если задан, поле handle не используется. */
  handles?: HandleSpec[]
  handle?: {
    type: HandleType
    length?: number
    /** Печатается у ручки, если заполнено. Например «R 620». */
    model?: string
    edge_offset?: number
    /** Менеджер ввёл отступ сам. Пока не задано, у распашной горизонтальной планки отступ пересчитывается как длина / 2 + 40. */
    edge_manual?: boolean
    center_height?: number | "mid"
  }
  /** Старое поле. При загрузке JSON превращается в горизонтальную планку. */
  towelRail?: {
    on: boolean
    place: "fixed" | "door"
    /** Для угловой: фронт или бок. */
    side?: "front" | "return"
    orientation: "horizontal" | "vertical"
    length: number
    model?: string
    edge_offset: number
    center_height: number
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
