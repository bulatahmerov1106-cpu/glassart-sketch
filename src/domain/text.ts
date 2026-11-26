import { finishes, formLabels, glassTints, handleLabels } from "@/config"
import { framesOf } from "@/draw/frames"
import type { Sketch } from "@/domain/types"

export const STEPS = [
  { id: "form", title: "Форма", lead: "Выберите тип ограждения. От него зависят размеры и фурнитура." },
  { id: "size", title: "Размеры", lead: "Габариты проёма в миллиметрах, как в замере." },
  { id: "panels", title: "Двери и глухие", lead: "Какая сторона открывается, а какая остаётся глухой." },
  { id: "opening", title: "Открывание", lead: "Куда ставится петля или в какую сторону уезжает створка." },
  { id: "hardware", title: "Фурнитура", lead: "Цвет и штанга. Число петель считается само." },
  { id: "handle", title: "Ручка", lead: "Тип ручки. Длина скобы от 200 до 500 мм." },
  { id: "glass", title: "Стекло", lead: "Толщина и вид стекла." },
  { id: "preview", title: "Предпросмотр", lead: "Лист А4. Его можно скопировать в смету или договор." },
] as const

export function sizeLine(sketch: Sketch): string {
  if (sketch.form === "corner-swing") {
    return `${sketch.widthMm} × ${sketch.depthMm} × ${sketch.heightMm}`
  }
  return `${sketch.widthMm} × ${sketch.heightMm}`
}

export function openingPhrase(sketch: Sketch): string {
  if (sketch.form === "corner-swing") {
    const doors = [sketch.corner.front, sketch.corner.side].filter((l) => l.role === "door")
    if (!doors.length) return ""
    const swings = new Set(doors.map((d) => d.swing))
    if (swings.size > 1) return "наружу и внутрь"
    return doors[0].swing === "out" ? "наружу" : "внутрь"
  }
  if (sketch.form === "inline-sliding") {
    const { position, movingCount, doorSide, slideDirection } = sketch.sliding
    if (movingCount === 2 && position === "centre") return "створки от центра"
    if (position === "side") return doorSide === "left" ? "створка слева" : "створка справа"
    return slideDirection === "right" ? "сдвиг вправо" : "сдвиг влево"
  }
  return ""
}

export function barPhrase(sketch: Sketch): string {
  const angles = framesOf(sketch)
    .filter((f) => f.role === "fixed" && f.barAngle != null)
    .map((f) => f.barAngle)
  const unique = [...new Set(angles)]
  if (!unique.length) return ""
  return `штанга ${unique.join(" и ")}°`
}

export function sheetCaption(sketch: Sketch): string {
  const glass = `Стекло ${sketch.glass.thicknessMm} мм, ${glassTints[sketch.glass.tint].label}`
  const finish = finishes[sketch.finish].label
  const handle =
    sketch.handle.type === "none"
      ? "без ручки"
      : sketch.handle.type === "bar"
        ? `ручка-скоба ${sketch.handle.lengthMm} мм`
        : `ручка: ${handleLabels[sketch.handle.type]}`
  return [glass, finish, handle, openingPhrase(sketch), barPhrase(sketch)].filter(Boolean).join(" · ")
}

export function formTitle(sketch: Sketch): string {
  return formLabels[sketch.form].sheet
}
