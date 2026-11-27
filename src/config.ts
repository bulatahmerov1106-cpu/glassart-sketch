/**
 * Настраиваемые величины по ТЗ v1.3.
 * Пороги петель, нахлёст раздвижной, диапазон скобы и стиль эталона 970.
 */
export const projection = {
  /** Коэффициент сокращения глубины. */
  k: 0.5,
  /** Угол отхода оси глубины, градусы. */
  angleDeg: 45,
} as const

/** Пороги авточисла петель [Б]. */
export const hinges = {
  /** Шире этого порога — плюс одна петля. */
  widthStepMm: 600,
  /** С этой высоты петель не меньше трёх. */
  heightMinThreeMm: 2200,
  /** Отступ крайних петель от кромок стекла. */
  offsetFromEdgesMm: 300,
} as const

export const cornerSlide = {
  /** Глухое на стороне = ширина стороны / fixedDivisor. */
  fixedDivisor: 2,
  /** Дверь = ширина стороны / fixedDivisor + overlap_mm. На листе не подписывается. */
  overlap_mm: 40,
} as const

export const slide = {
  /** Нахлёст створки на соседа, мм. На листе не подписывается. */
  overlap_mm: 40,
  /** Нижний П-профиль включён по умолчанию. */
  bottom_u_profile: true,
  /** Нижняя линия трека ниже верха стекла, мм мира. */
  trackBelowTopMm: 50,
  /** Верх трека ниже верха стекла, мм мира. На лист не вылезает выше кромки. */
  trackTopBelowMm: 24,
  /** Плоскость двери и трека за глухим, мм мира. Малая, чтобы проекция не подняла трек над стеклом. */
  trackDepthMm: 28,
} as const

/** Ручка раздвижной двери: у ведущего края, не по центру полотна. */
export const slideHandle = {
  /** От ведущего края до центра кнопки, мм. */
  edgeOffsetMm: 60,
  /** От низа стекла до центра ручки, мм. */
  heightMm: 1000,
} as const

/** Угловая: кнопки двух дверей иначе сливаются в проекции. Отступ больше, чем у прямой раздвижной. */
export const cornerHandle = {
  /** 100 мм на листе ещё соприкасает кружки. 120 мм даёт зазор между ними. */
  edgeOffsetMm: 120,
} as const

export const handleLimits = {
  min: 200,
  max: 800,
  /** Длина скобы по умолчанию, как в эталоне №1. */
  defaultLength: 470,
  /** Зазор от притвора до края горизонтальной планки, мм. Пока отступ не введён вручную, центр = длина / 2 + это значение. */
  edgeOffset: 40,
  /** Высота центра скобы на эталоне №1, мм. На листе — выноска от пола. */
  centerHeight: 1025,
} as const

export const glassThicknesses = [8, 10] as const

export const glassTypes = [
  { id: "clear", label: "прозрачное" },
  { id: "ultra-clear", label: "осветлённое" },
  { id: "bronze", label: "бронза" },
  { id: "graphite", label: "графит" },
  { id: "frosted", label: "матовое" },
] as const

export const hardwareColors = [
  { id: "PC", label: "хром" },
  { id: "SC", label: "сатин" },
  { id: "BL", label: "чёрный" },
  { id: "GL", label: "золото" },
  { id: "BR", label: "бронза" },
] as const

/** Стиль эталона 970. Линейные толщины — миллиметры бумаги. */
export const style = {
  frameInsetMm: 7,
  frameStroke: 0.35,
  frameColor: "#1A365D",
  titlePt: 11,
  subtitlePt: 7.2,
  ruleStroke: 0.28,
  glass: "#E7F1F8",
  glassDoor: "#DCEAF4",
  glassEdge: "#D4E4EE",
  glassTop: "#F3F8FB",
  edge: "#2A2A2A",
  edgeStroke: 0.32,
  doorStroke: 0.38,
  jointStroke: 0.5,
  wallFill: "#D8D8D8",
  wallEdge: "#6A6A6A",
  wallStroke: 0.32,
  dim: "#1A1A1A",
  accent: "#1A365D",
  accent2: "#2C5282",
  bar: "#4A545C",
  barDark: "#2E363C",
  handle: "#2A2A2A",
  /** Кнопка на листе: диаметр 4,4 мм, серый металл, не белая «дыра». */
  knobPaperRadius: 2.2,
  knobFill: "#9aa3ad",
  knobStroke: "#3d4650",
  knobShine: "#f4f6f8",
  muted: "#555555",
  /** Условная толщина торца на чертеже, мм мира. */
  thicknessVisualMm: 18,
  /** Штанга над кромкой, мм мира. Условность эталона для штанги во всю длину. */
  barLiftMm: 50,
  /** Ось трубки 90° и 45° — на верхней грани коннектора, мм над кромкой. */
  tubeAboveMm: 25,
  /** Коннектор на кромке: ширина вдоль стекла и высота над кромкой, мм. */
  connectorAlongMm: 40,
  connectorRiseMm: 25,
  wallBandMm: 80,
  wallOverMm: 70,
  hingePaper: { w: 2.9, h: 6.8 },
  connectorPaper: 2.7,
  wallFittingPaper: 3,
  cornerFittingPaper: 3.4,
  barStroke: 1.55,
  handleStroke: 1.55,
  /** Скоба чуть к зрителю, чтобы не сливалась со штангой. */
  handleDepthMm: -25,
} as const

export const sheet = {
  widthMm: 210,
  heightMm: 297,
  dpi: 300,
  /** Знаменатель масштаба эталона №1 на A4. */
  referenceScale: 12,
} as const

export const scaleSeries = [8, 10, 10.5, 12, 15, 18, 20, 24, 30] as const
