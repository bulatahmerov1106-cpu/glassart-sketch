import { handleLimits } from "@/config"
import { cornerSideGlass, slidingGlassWidth, slidingOverall } from "@/domain/resolve"
import type { Sketch } from "@/domain/types"

export type IssueCode = "E-REQ" | "E-POS" | "E-RANGE" | "E-CFG"

export type Issue = { code: IssueCode; message: string }

export function validate(sketch: Sketch): Issue[] {
  const errors: Issue[] = []
  const pos = (name: string, value: number | undefined) => {
    if (value == null || Number.isNaN(value)) errors.push({ code: "E-REQ", message: `${name}: укажите число.` })
    else if (value <= 0) errors.push({ code: "E-POS", message: `${name}: нужно число больше нуля.` })
  }

  if (!sketch.layout) errors.push({ code: "E-REQ", message: "Выберите тип ограждения." })
  pos("Высота", sketch.height)

  if (sketch.layout === "L") {
    if (!sketch.front.panels.length) errors.push({ code: "E-CFG", message: "На фронте нет панелей." })
    for (const panel of sketch.front.panels) pos("Ширина панели", panel.width)
    if (!sketch.return?.panels.length) errors.push({ code: "E-CFG", message: "Нет полотна возврата." })
    for (const panel of sketch.return?.panels ?? []) pos("Глубина возврата", panel.width)
    const doors = sketch.front.panels.filter((p) => p.kind === "door")
    if (doors.length > 1) errors.push({ code: "E-CFG", message: "У распашной в v1 одна дверь." })
    for (const door of doors) {
      const edge = door.swing?.hinge_edge
      const meet = edge === "left" ? "right" : "left"
      const index = sketch.front.panels.indexOf(door)
      const neighbor = meet === "right" ? sketch.front.panels[index + 1] : sketch.front.panels[index - 1]
      const wallStop = meet === "right" ? sketch.front.wall_free_end : false
      if (!neighbor && !wallStop) errors.push({ code: "E-CFG", message: "У притвора нет упора: глухой панели или стены." })
    }
  }

  if (sketch.layout === "walkin") {
    const panel = sketch.front.panels[0]
    if (!panel || panel.kind !== "fixed") errors.push({ code: "E-CFG", message: "У walk-in одна глухая панель." })
    pos("Ширина", panel?.width)
    const mode = sketch.bar?.mode
    if (mode !== "wall_90" && mode !== "wall_45") errors.push({ code: "E-CFG", message: "У walk-in штанга 90° или 45°." })
    if (mode === "wall_90" || mode === "wall_45") pos("Глубина зоны", sketch.bar?.wall_distance)
  }

  if (sketch.layout === "slide_line") {
    const slide = sketch.slide
    if (!slide) errors.push({ code: "E-CFG", message: "Нет параметров раздвижной." })
    else {
      if (slide.moving_count !== 1) {
        errors.push({ code: "E-CFG", message: "У раздвижной в линию одна дверь и одна глухая. Две створки бывают только у угловой, её в этой версии нет." })
      }
      const raw = slide as { position?: string }
      if (raw.position === "center") {
        errors.push({ code: "E-CFG", message: "Створку по центру не делают: глухая с одной стороны, дверь с другой." })
      }
      pos("Проём", slide.opening)
      const fixed = sketch.front.panels.filter((p) => p.kind === "fixed")
      if (fixed.length !== 1 || sketch.front.panels.length !== 1) {
        errors.push({ code: "E-CFG", message: "В линии ровно два стекла: одна глухая и одна дверь." })
      }
      for (const panel of fixed) pos("Ширина глухой", panel.width)
    }
  }

  const handle = sketch.handle
  if (handle && (handle.type === "horizontal" || handle.type === "vertical")) {
    if (handle.length == null || Number.isNaN(handle.length)) {
      errors.push({ code: "E-RANGE", message: "Укажите длину скобы от 200 до 500 мм." })
    } else if (handle.length < handleLimits.min || handle.length > handleLimits.max) {
      errors.push({ code: "E-RANGE", message: `Длина скобы: от ${handleLimits.min} до ${handleLimits.max} мм.` })
    }
  }

  if (sketch.layout === "corner_slide") {
    const front = sketch.front.panels[0]
    const side = sketch.return?.panels[0]
    if (!front || sketch.front.panels.length !== 1) errors.push({ code: "E-CFG", message: "У угловой раздвижной одна ширина фронта." })
    if (!side) errors.push({ code: "E-CFG", message: "У угловой раздвижной нет ширины бока." })
    pos("Фронт", front?.width)
    pos("Бок", side?.width)
    if (sketch.bar?.mode && sketch.bar.mode !== "none") errors.push({ code: "E-CFG", message: "У угловой раздвижной штанги нет." })
  }

  if (!["L", "slide_line", "walkin", "corner_slide"].includes(sketch.layout)) {
    errors.push({ code: "E-CFG", message: "Неизвестный тип ограждения." })
  }
  const mode = sketch.bar?.mode
  if (mode && !["none", "wall_90", "wall_45", "along_180"].includes(mode)) {
    errors.push({ code: "E-CFG", message: "Неизвестный режим штанги." })
  }

  return errors
}

export function warnings(sketch: Sketch): string[] {
  const notes: string[] = []
  if (sketch.height > 2600) notes.push("Высота больше 2600 мм: обычно нужно ЧПУ.")
  if (sketch.layout === "L") {
    for (const door of sketch.front.panels.filter((p) => p.kind === "door")) {
      if (door.width > 1000 || sketch.height > 2200) notes.push("Необычно большая дверь. Эскиз всё равно строится.")
      const length = sketch.handle?.length ?? 0
      const edge = sketch.handle?.edge_offset ?? handleLimits.edgeOffset
      if (sketch.handle && sketch.handle.type !== "knob" && length + edge > door.width) {
        notes.push("Скоба не помещается на полотно. Длина в допуске, это предупреждение.")
      }
    }
  }
  if (sketch.layout === "slide_line") {
    const overall = slidingOverall(sketch) ?? 0
    if (overall > 0 && (overall < 1100 || overall > 2000)) {
      notes.push("Ширина раздвижной вне обычных 1100–2000 мм. Это подсказка, не ошибка.")
    }
    const glass = slidingGlassWidth(sketch)
    if (glass != null) notes.push(`Стекло створки = проём + нахлёст = ${glass} мм.`)
  }
  if (sketch.layout === "corner_slide") {
    const front = cornerSideGlass(sketch.front.panels[0]?.width ?? 0)
    const side = cornerSideGlass(sketch.return?.panels[0]?.width ?? 0)
    notes.push(`Фронт: глухая ${front.fixed} мм, дверь ${front.door} мм. Бок: глухая ${side.fixed} мм, дверь ${side.door} мм.`)
  }
  return notes
}
