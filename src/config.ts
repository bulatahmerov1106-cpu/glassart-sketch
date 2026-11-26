/**
 * Все настраиваемые величины эскиза.
 * Чертёж, петли, штанга, ручка и лист читают числа отсюда, а не из вёрстки.
 * Кабинетная проекция: ось глубины под 45°, длины по ней умножаются на K.
 */
export const projection = {
  /** Коэффициент искажения по оси глубины. */
  k: 0.5,
  /** Угол оси глубины к горизонтали, градусы. */
  angleDeg: 45,
} as const

/** Допустимые диапазоны ввода, миллиметры. */
export const limits = {
  widthMm: { min: 400, max: 3000 },
  depthMm: { min: 400, max: 3000 },
  heightMm: { min: 1600, max: 2600 },
  handleLengthMm: { min: 200, max: 500 },
  barLengthMm: { min: 150, max: 1500 },
  panelWidthMm: { min: 200, max: 1600 },
} as const

/**
 * Число петель на распашную створку. Первое подходящее правило побеждает.
 * Широкая створка 970 мм при высоте 2050 мм попадает во второе правило: 3 петли.
 */
export const hingeRules: { maxHeightMm: number; maxWidthMm: number; count: number }[] = [
  { maxHeightMm: 2200, maxWidthMm: 800, count: 2 },
  { maxHeightMm: 2400, maxWidthMm: 1100, count: 3 },
  { maxHeightMm: Infinity, maxWidthMm: Infinity, count: 4 },
]

/** Отступ крайней петли от верха и от низа створки. */
export const hingeInsetMm = 180

export const hardware = {
  /** Диаметр штанги. */
  barDiameterMm: 20,
  /** Насколько ось штанги приподнята над верхней кромкой стекла. */
  barAboveGlassMm: 12,
  /** Фрагмент стены в точке крепления штанги под 90°. */
  barWallPatchMm: 90,
  /** Высота пятна стены у штанги. */
  barWallPatchHeightMm: 160,
  hingeLeafMm: { along: 28, tall: 78, barrel: 8 },
  handleWidthMm: 24,
  handleInsetMm: 80,
  knobSizeMm: 48,
  /** Вылет дуги открывания от кромки створки. Полный радиус двери заслонил бы лист. */
  openingArcDeg: 68,
  openingReachMm: 220,
  wallProfileMm: 16,
  /** Насколько подвижная створка выдвинута к зрителю относительно глухой. */
  slideOffsetMm: 22,
  /** Нахлёст створки на соседнее полотно, без размерной линии. */
  slideOverlapMm: 20,
  trackHeightMm: 30,
  trackDepthMm: 36,
  trackOverhangMm: 12,
  uHeightMm: 28,
  uDepthMm: 24,
  uLipMm: 5,
} as const

export const drawing = {
  wallBandMm: 70,
  /** Насколько стена уходит в глубину на эскизе. */
  wallDepthMm: 140,
  /** Отступ размерной линии от контура, мм листа. */
  dimOffsetMm: 9,
  dimTextMm: 3.15,
  dimArrowMm: 2.15,
  titleMm: 5.2,
  subtitleMm: 3.35,
  captionMm: 2.7,
  noteMm: 2.5,
} as const

export const sheet = {
  widthMm: 210,
  heightMm: 297,
  /** Поля чертежа внутри рамки. */
  frameInsetMm: 8,
  /** Зона чертежа под заголовком. */
  drawTopMm: 42,
  drawBottomMm: 16,
  drawSideMm: 12,
  /** Запас листа под размерные линии. */
  dimPadMm: 14,
  dpi: 300,
  ink: "#1c1917",
  dim: "#292524",
  muted: "#57534e",
  paper: "#ffffff",
  hatch: "#8a847c",
  glassStroke: "#1c1917",
  sheen: "rgba(255,255,255,0.85)",
} as const

export const glassTints: Record<
  string,
  { fill: string; label: string }
> = {
  clear: { fill: "rgba(190, 220, 232, 0.55)", label: "прозрачное" },
  "ultra-clear": { fill: "rgba(222, 238, 244, 0.42)", label: "осветлённое" },
  bronze: { fill: "rgba(186, 148, 96, 0.42)", label: "бронза" },
  graphite: { fill: "rgba(90, 98, 106, 0.4)", label: "графит" },
  frosted: { fill: "rgba(206, 210, 214, 0.78)", label: "матовое" },
}

export const finishes: Record<
  string,
  { fill: string; stroke: string; label: string }
> = {
  chrome: { fill: "#d9dde2", stroke: "#3f444a", label: "хром" },
  black: { fill: "#2b2b2b", stroke: "#111111", label: "чёрный матовый" },
  gold: { fill: "#d7b98a", stroke: "#6e522c", label: "золото" },
  satin: { fill: "#c9c4bb", stroke: "#5e5954", label: "сатин" },
  white: { fill: "#f3f3f1", stroke: "#8d8d8a", label: "белый" },
}

export const handleLabels: Record<string, string> = {
  none: "без ручки",
  bar: "скоба",
  knob: "кноб",
  square: "квадратная кнопка",
}

export const formLabels: Record<string, { title: string; sheet: string; hint: string }> = {
  "corner-swing": {
    title: "Г-образная распашная",
    sheet: "Г-образная распашная",
    hint: "Две стороны под прямым углом: распашная створка и глухая панель.",
  },
  "inline-sliding": {
    title: "Раздвижная в линию",
    sheet: "Раздвижная в линию",
    hint: "Прямой проём: одна или две подвижные створки, сбоку или по центру.",
  },
  "walk-in": {
    title: "Открытая панель",
    sheet: "Открытая панель",
    hint: "Одно глухое полотно со штангой. Вход без двери.",
  },
}
