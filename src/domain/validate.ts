import { handleLimits } from "@/config"
import { cornerSideGlass, resolve, slidingGlassWidth, slidingOverall } from "@/domain/resolve"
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
    for (const panel of sketch.front.panels) {
      if (panel.kind === "door" && !(panel.width > 0)) {
        errors.push({ code: "E-POS", message: "Ширина двери не может быть 0. Уменьшите глухую часть фронта." })
      } else pos("Ширина панели", panel.width)
    }
    if (!sketch.return?.panels.length) errors.push({ code: "E-CFG", message: "Нет полотна возврата." })
    for (const panel of sketch.return?.panels ?? []) pos("Глубина возврата", panel.width)
    const doors = sketch.front.panels.filter((p) => p.kind === "door")
    if (!doors.length) errors.push({ code: "E-CFG", message: "В Г-образной нужна дверь. Две глухие выбрать нельзя." })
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
    if (mode && !["none", "wall_90", "wall_45", "along_180", "stabilizer"].includes(mode)) {
      errors.push({ code: "E-CFG", message: "Неизвестный режим штанги." })
    }
    if (mode === "wall_90" || mode === "wall_45" || mode === "along_180" || mode === "stabilizer") pos("Глубина зоны", sketch.bar?.wall_distance)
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

  const specs = sketch.handles ?? (sketch.handle ? [sketch.handle] : [])
  for (const handle of specs) {
    if (handle.type !== "horizontal" && handle.type !== "vertical") continue
    if (handle.length == null || Number.isNaN(handle.length)) {
      errors.push({ code: "E-RANGE", message: `Укажите длину от ${handleLimits.min} до ${handleLimits.max} мм.` })
    } else if (handle.length < handleLimits.min || handle.length > handleLimits.max) {
      errors.push({ code: "E-RANGE", message: `Длина скобы: от ${handleLimits.min} до ${handleLimits.max} мм.` })
    }
  }

  if (sketch.layout === "niche" || sketch.layout === "U" || sketch.layout === "trapezoid") {
    const doors = sketch.front.panels.filter((panel) => panel.kind === "door")
    if (doors.length !== 1) errors.push({ code: "E-CFG", message: "Нужна одна дверь." })
    for (const panel of sketch.front.panels) {
      if (!(panel.width > 0)) errors.push({ code: "E-POS", message: "Ширина створки не может быть 0." })
      if (panel.kind === "door" && panel.width < 200) errors.push({ code: "E-POS", message: "Ширина двери не может быть 0. Оставьте двери не меньше 200 мм." })
    }
    if (sketch.layout === "U") {
      pos("Глубина слева", sketch.return?.panels[0]?.width)
      pos("Глубина справа", sketch.right?.panels[0]?.width)
    }
    if (sketch.layout === "trapezoid") {
      pos("Вдоль левой стены", sketch.trapezoid?.leftAlong)
      pos("Вдоль правой стены", sketch.trapezoid?.rightAlong)
    }
    if (sketch.layout === "niche" && sketch.bar?.mode && sketch.bar.mode !== "none" && !sketch.front.panels.some((panel) => panel.kind === "fixed")) {
      errors.push({ code: "E-CFG", message: "На дверь ничего не крепится. Добавьте глухое, чтобы поставить штангу." })
    }
  }

  if (sketch.layout === "corner_slide") {
    const front = sketch.front.panels[0]
    const side = sketch.return?.panels[0]
    if (!front || sketch.front.panels.length !== 1) errors.push({ code: "E-CFG", message: "У угловой раздвижной одна ширина фронта." })
    if (!side) errors.push({ code: "E-CFG", message: "У угловой раздвижной нет ширины бока." })
    pos("Фронт", front?.width)
    pos("Бок", side?.width)
    if (sketch.bar?.mode && !["none", "wall_90", "wall_45", "along_180", "stabilizer"].includes(sketch.bar.mode)) {
      errors.push({ code: "E-CFG", message: "Неизвестный режим штанги." })
    }
  }

  if (!["L", "slide_line", "walkin", "corner_slide", "niche", "U", "trapezoid"].includes(sketch.layout)) {
    errors.push({ code: "E-CFG", message: "Неизвестный тип ограждения." })
  }
  const mode = sketch.bar?.mode
  if (mode && !["none", "wall_90", "wall_45", "along_180", "stabilizer"].includes(mode)) {
    errors.push({ code: "E-CFG", message: "Неизвестный режим штанги." })
  }

  return errors
}

export function warnings(sketch: Sketch): string[] {
  const notes: string[] = []
  if (sketch.height > 2600) notes.push("Высота больше 2600 мм: обычно нужно ЧПУ.")
  const swing = sketch.layout !== "slide_line" && sketch.layout !== "corner_slide" && sketch.layout !== "walkin"
  for (const panel of sketch.front.panels) {
    if (!(panel.width > 0)) continue
    if (swing && panel.kind === "door" && panel.width > 900) notes.push(`Дверь ${panel.width} мм шире 900 мм. Эскиз всё равно строится.`)
    if (swing && panel.kind === "door" && panel.width < 500) notes.push(`Дверь ${panel.width} мм уже 500 мм. Эскиз всё равно строится.`)
    if (panel.kind === "fixed" && panel.width < 200) notes.push(`Глухое ${panel.width} мм уже 200 мм. Эскиз всё равно строится.`)
  }
  for (const panel of [...(sketch.return?.panels ?? []), ...(sketch.right?.panels ?? [])]) {
    if (panel.width > 0 && panel.width < 200) notes.push(`Глухое ${panel.width} мм уже 200 мм. Эскиз всё равно строится.`)
  }
  if (sketch.layout === "L") {
    for (const door of sketch.front.panels.filter((p) => p.kind === "door")) {
      if (door.width > 1000 || sketch.height > 2200) notes.push("Необычно большая дверь. Эскиз всё равно строится.")
    }
  }
  notes.push(...handleFitWarnings(sketch))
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
    const frontFixed = sketch.corner?.frontFixed ?? front.fixed
    const frontDoor = sketch.corner?.frontDoor ?? front.door
    const sideFixed = sketch.corner?.sideFixed ?? side.fixed
    const sideDoor = sketch.corner?.sideDoor ?? side.door
    notes.push(`Фронт: глухая ${frontFixed} мм, дверь ${frontDoor} мм. Бок: глухая ${sideFixed} мм, дверь ${sideDoor} мм.`)
  }
  return notes
}

function handleFitWarnings(sketch: Sketch): string[] {
  if (!sketch.handle && !sketch.handles?.length) return []
  const model = resolve(sketch)
  const pieces = handlePieces(model.handle, model.grips)
  if (!pieces.length) return []
  const notes = new Set<string>()
  for (const piece of pieces) {
    const host = hostPane(piece, model.panes)
    if (!host) continue
    const along = host.role === "return" ? "y" : "x"
    const hostMin = Math.min(host.a[along], host.b[along])
    const hostMax = Math.max(host.a[along], host.b[along])
    const pieceMin = Math.min(piece.a[along], piece.b[along])
    const pieceMax = Math.max(piece.a[along], piece.b[along])
    const zMin = Math.min(piece.a.z, piece.b.z)
    const zMax = Math.max(piece.a.z, piece.b.z)
    if (pieceMin < hostMin - 0.5 || pieceMax > hostMax + 0.5 || zMin < -0.5 || zMax > sketch.height + 0.5) {
      notes.add("Ручка выходит за стекло. Увеличьте отступ от края или укоротите планку.")
    }
    const fixed = model.panes.find((pane) => pane.kind === "fixed" && pane.role === host.role)
    if (fixed && host.kind === "sliding") {
      const overlapMin = Math.max(hostMin, Math.min(fixed.a[along], fixed.b[along]))
      const overlapMax = Math.min(hostMax, Math.max(fixed.a[along], fixed.b[along]))
      if (overlapMax - overlapMin > 1 && pieceMax > overlapMin + 0.5 && pieceMin < overlapMax - 0.5) {
        notes.add("Ручка попадает в зону нахлёста. Сдвиньте её к ведущему краю.")
      }
    }
  }
  return [...notes]
}

function hostPane(piece: { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number } }, panes: ReturnType<typeof resolve>["panes"]) {
  const mid = { x: (piece.a.x + piece.b.x) / 2, y: (piece.a.y + piece.b.y) / 2 }
  const ranked = panes.map((pane) => {
    const along = pane.role === "return" ? "y" : "x"
    const at = along === "x" ? mid.x : mid.y
    const min = Math.min(pane.a[along], pane.b[along])
    const max = Math.max(pane.a[along], pane.b[along])
    const plane = pane.role === "return" ? Math.abs(mid.x - pane.a.x) : Math.abs(mid.y - pane.a.y)
    const inside = at >= min - 1 && at <= max + 1
    return { pane, inside, plane }
  })
  const inside = ranked.filter((item) => item.inside).sort((a, b) => a.plane - b.plane)
  if (inside.length) return inside[0].pane
  return ranked.sort((a, b) => a.plane - b.plane)[0]?.pane
}

function handlePieces(
  handle: ReturnType<typeof resolve>["handle"],
  grips: { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number } }[],
): { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number } }[] {
  if (!handle) return grips
  if (handle.type === "knob") return [...handle.at.map((at) => ({ a: at, b: at })), ...grips]
  return grips.length ? grips : [{ a: handle.a, b: handle.b }]
}
