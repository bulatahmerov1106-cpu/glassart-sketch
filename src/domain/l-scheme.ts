import type { Panel, Side, Sketch } from "@/domain/types"

export const doorMinMm = 200

export type DoorScheme = "corner" | "wall" | "full"

export function frontTotal(sketch: Sketch): number {
  return sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
}

export function doorScheme(sketch: Sketch): DoorScheme {
  const panels = sketch.front.panels
  const doors = panels.filter((panel) => panel.kind === "door")
  if (doors.length !== 1 || panels.length < 2) return "full"
  const doorAt = panels.findIndex((panel) => panel.kind === "door")
  const cornerOnLeft = (sketch.return_side ?? "left") === "left"
  const doorOnLeft = doorAt === 0
  return cornerOnLeft === doorOnLeft ? "corner" : "wall"
}

function splitFront(total: number, doorWidth?: number, fixedWidth?: number): { door: number; fixed: number } {
  if (doorWidth != null && fixedWidth != null && doorWidth + fixedWidth === total && doorWidth >= doorMinMm && fixedWidth > 0) {
    return { door: doorWidth, fixed: fixedWidth }
  }
  if (doorWidth != null && doorWidth >= doorMinMm && doorWidth < total) {
    return { door: doorWidth, fixed: total - doorWidth }
  }
  const fixed = Math.max(1, Math.round((total * 370) / 970))
  const door = total - fixed
  if (door < doorMinMm) return { door: doorMinMm, fixed: total - doorMinMm }
  return { door, fixed }
}

export function applyDoorScheme(sketch: Sketch, scheme: DoorScheme): Sketch {
  const total = Math.max(frontTotal(sketch), doorMinMm)
  const swing = sketch.front.panels.find((panel) => panel.swing)?.swing
  const side: Side = sketch.return_side ?? "left"
  const hinge: Side = scheme === "wall" ? (side === "left" ? "right" : "left") : (side === "left" ? "left" : "right")
  const existingDoor = sketch.front.panels.find((panel) => panel.kind === "door")
  const existingFixed = sketch.front.panels.find((panel) => panel.kind === "fixed")
  if (scheme === "full") {
    return {
      ...sketch,
      front: {
        ...sketch.front,
        panels: [{ kind: "door", width: total, swing: { hinge_edge: hinge, direction: swing?.direction ?? "out", angle: 90 } }],
      },
    }
  }
  const widths = splitFront(total, existingDoor?.width, existingFixed?.width)
  const door: Panel = {
    kind: "door",
    width: widths.door,
    swing: { hinge_edge: hinge, direction: swing?.direction ?? "out", angle: 90 },
  }
  const fixed: Panel = { kind: "fixed", width: widths.fixed }
  const doorFirst = (side === "left") === (scheme === "corner")
  return { ...sketch, front: { ...sketch.front, panels: doorFirst ? [door, fixed] : [fixed, door] } }
}

/** Глухая часть не может съесть дверь. Возвращает сообщение, если запрошенная ширина не влезла. */
export function setFrontFixed(sketch: Sketch, fixedWidth: number): { sketch: Sketch; message: string | null } {
  const total = Math.max(frontTotal(sketch), doorMinMm)
  const requested = Math.max(0, Math.round(fixedWidth))
  const maxFixed = total - doorMinMm
  const fixed = Math.min(requested, maxFixed)
  const message = requested > maxFixed
    ? `Ширина двери не может быть 0. Фронт ${total} мм, глухой части оставьте не больше ${maxFixed} мм.`
    : null
  const scheme = doorScheme(sketch) === "full" ? "corner" : doorScheme(sketch)
  const next = applyDoorScheme(sketch, scheme)
  const panels = next.front.panels.map((panel) => {
    if (panel.kind === "fixed") return { ...panel, width: fixed }
    if (panel.kind === "door") return { ...panel, width: total - fixed }
    return panel
  })
  return { sketch: { ...next, front: { ...next.front, panels } }, message }
}

export function keepDoorWidth(panels: Panel[], minimum = doorMinMm): Panel[] {
  const door = panels.find((panel) => panel.kind === "door")
  if (!door || door.width >= minimum) return panels
  const fixed = panels.find((panel) => panel.kind === "fixed")
  const deficit = minimum - door.width
  if (!fixed || fixed.width <= deficit) {
    return panels.map((panel) => (panel.kind === "door" ? { ...panel, width: Math.max(panel.width, minimum) } : panel))
  }
  return panels.map((panel) => {
    if (panel.kind === "door") return { ...panel, width: minimum }
    if (panel === fixed) return { ...panel, width: panel.width - deficit }
    return panel
  })
}
