import type { Panel, Sketch } from "@/domain/types"

function splitEven(total: number, parts: number): number[] {
  const base = Math.floor(total / parts)
  const widths = Array.from({ length: parts }, () => base)
  widths[widths.length - 1] = total - base * (parts - 1)
  return widths
}

/** Раскладка полотен по числу створок и положению. Сумма равна ширине проёма. */
export function autoPanels(sketch: Pick<Sketch, "widthMm" | "sliding">): Panel[] {
  const { movingCount, position, doorSide } = sketch.sliding
  const width = sketch.widthMm
  const door = (widthMm: number): Panel => ({ role: "door", widthMm })
  const fixed = (widthMm: number): Panel => ({ role: "fixed", widthMm })

  if (movingCount === 1 && position === "side") {
    const [a, b] = splitEven(width, 2)
    return doorSide === "right" ? [fixed(a), door(b)] : [door(a), fixed(b)]
  }
  if (movingCount === 1 && position === "centre") {
    const side = Math.round(width * 0.25)
    return [fixed(side), door(width - 2 * side), fixed(side)]
  }
  if (movingCount === 2 && position === "side") {
    const [a, b, c] = splitEven(width, 3)
    return doorSide === "right"
      ? [fixed(a), door(b), door(c)]
      : [door(a), door(b), fixed(c)]
  }
  const [a, b, c, d] = splitEven(width, 4)
  return [fixed(a), door(b), door(c), fixed(d)]
}

/** Меняет ширину одной панели. Остаток забирает другая панель, сумма проёма не плывёт. */
export function setPanelWidth(panels: Panel[], index: number, widthMm: number): Panel[] {
  const copy = panels.map((p) => ({ ...p }))
  const target = panels.reduce((sum, p) => sum + p.widthMm, 0)
  const rounded = Math.max(1, Math.round(widthMm))
  const restIndex = index === copy.length - 1 ? 0 : copy.length - 1
  copy[index].widthMm = rounded
  const used = copy.reduce((sum, p, i) => (i === restIndex ? sum : sum + p.widthMm), 0)
  copy[restIndex].widthMm = Math.max(1, target - used)
  return copy
}

export function rescalePanels(panels: Panel[], widthMm: number): Panel[] {
  const sum = panels.reduce((s, p) => s + p.widthMm, 0) || 1
  const scaled = panels.map((p) => ({
    ...p,
    widthMm: Math.max(1, Math.round((p.widthMm / sum) * widthMm)),
  }))
  const drift = widthMm - scaled.reduce((s, p) => s + p.widthMm, 0)
  scaled[scaled.length - 1].widthMm += drift
  return scaled
}
