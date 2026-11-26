import { limits } from "@/config"
import { autoPanels } from "@/domain/panels"
import type { Panel, Sketch } from "@/domain/types"

const finishes = new Set(["chrome", "black", "gold", "satin", "white"])
const tints = new Set(["clear", "ultra-clear", "bronze", "graphite", "frosted"])
const forms = new Set(["corner-swing", "inline-sliding", "walk-in"])
const thicknesses = new Set([6, 8, 10])
const handleTypes = new Set(["none", "bar", "knob", "square"])
const barAngles = new Set([90, 45, 180])

export function validate(sketch: Sketch): string[] {
  const errors: string[] = []
  const { widthMm: wL, depthMm: dL, heightMm: hL, handleLengthMm: hand, barLengthMm: bar, panelWidthMm: panel } = limits

  if (!forms.has(sketch.form)) errors.push("Неизвестная форма ограждения.")
  checkRange(errors, "Ширина", sketch.widthMm, wL.min, wL.max)
  checkRange(errors, "Высота", sketch.heightMm, hL.min, hL.max)
  if (sketch.form === "corner-swing") {
    checkRange(errors, "Глубина", sketch.depthMm, dL.min, dL.max)
    const doors = [sketch.corner.front, sketch.corner.side].filter((l) => l.role === "door")
    if (!doors.length) errors.push("Для распашной формы нужна хотя бы одна дверь.")
    for (const leaf of [sketch.corner.front, sketch.corner.side]) {
      if (leaf.role === "fixed" && leaf.barAngle != null && !barAngles.has(leaf.barAngle)) {
        errors.push("Угол штанги: 90, 45 или 180 градусов.")
      }
      if (leaf.role === "fixed" && leaf.barAngle === 90) {
        checkRange(errors, "Длина штанги", leaf.barLengthMm, bar.min, bar.max)
      }
    }
  }
  if (sketch.form === "inline-sliding") {
    if (sketch.sliding.movingCount !== 1 && sketch.sliding.movingCount !== 2) {
      errors.push("Подвижных створок может быть одна или две.")
    }
    if (sketch.sliding.position !== "side" && sketch.sliding.position !== "centre") {
      errors.push("Положение створок: сбоку или по центру.")
    }
    const panels = sketch.sliding.panels.length ? sketch.sliding.panels : autoPanels(sketch)
    const doors = panels.filter((p) => p.role === "door").length
    if (doors !== sketch.sliding.movingCount) {
      errors.push("Число дверей в раскладке не совпадает с выбранным.")
    }
    const sum = panels.reduce((s, p) => s + p.widthMm, 0)
    if (sum !== sketch.widthMm) {
      errors.push(`Сумма ширин панелей ${sum} мм не равна проёму ${sketch.widthMm} мм.`)
    }
    for (const p of panels) checkRange(errors, "Ширина панели", p.widthMm, panel.min, panel.max)
    if (sketch.sliding.barAngle != null && !barAngles.has(sketch.sliding.barAngle)) {
      errors.push("Угол штанги: 90, 45 или 180 градусов.")
    }
    if (sketch.sliding.barAngle === 90) {
      checkRange(errors, "Длина штанги", sketch.sliding.barLengthMm, bar.min, bar.max)
    }
  }
  if (sketch.form === "walk-in") {
    if (!barAngles.has(sketch.walkIn.barAngle)) errors.push("Угол штанги: 90, 45 или 180 градусов.")
    if (sketch.walkIn.barAngle === 90) {
      checkRange(errors, "Длина штанги", sketch.walkIn.barLengthMm, bar.min, bar.max)
    }
  }
  if (!finishes.has(sketch.finish)) errors.push("Неизвестный цвет фурнитуры.")
  if (!tints.has(sketch.glass.tint)) errors.push("Неизвестный вид стекла.")
  if (!thicknesses.has(sketch.glass.thicknessMm)) errors.push("Толщина стекла: 6, 8 или 10 мм.")
  if (!handleTypes.has(sketch.handle.type)) errors.push("Неизвестный тип ручки.")
  if (sketch.handle.type === "bar") {
    checkRange(errors, "Длина ручки", sketch.handle.lengthMm, hand.min, hand.max)
  }
  return errors
}

function checkRange(errors: string[], name: string, value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    errors.push(`${name}: укажите число.`)
    return
  }
  if (value < min || value > max) errors.push(`${name}: от ${min} до ${max} мм.`)
}

export function panelsSum(panels: Panel[]): number {
  return panels.reduce((s, p) => s + p.widthMm, 0)
}
