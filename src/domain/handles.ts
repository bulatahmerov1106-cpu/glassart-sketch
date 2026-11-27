import { cornerHandle, handleLimits, slideHandle } from "@/config"
import { cornerGlasses, slidingGlassWidth } from "@/domain/resolve"
import type { HandleSpec, Sketch } from "@/domain/types"

export type GlassChoice = { id: string; label: string; kind: "door" | "fixed" }

/** Стёкла, на которые можно поставить ручку: двери и глухие текущей конфигурации. */
export function glassChoices(sketch: Sketch): GlassChoice[] {
  if (sketch.layout === "walkin") {
    const width = sketch.front.panels[0]?.width ?? 0
    return [{ id: "fixed", label: `Глухая ${width}`, kind: "fixed" }]
  }
  if (sketch.layout === "slide_line") {
    const fixed = sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? 0
    const door = slidingGlassWidth(sketch) ?? 0
    return [
      { id: "door", label: `Дверь ${door}`, kind: "door" },
      { id: "fixed", label: `Глухая ${fixed}`, kind: "fixed" },
    ]
  }
  if (sketch.layout === "U" || sketch.layout === "trapezoid") {
    const front = sketch.front.panels.map((panel, index) => ({
      id: `front-${index}`,
      label: `${panel.kind === "door" ? "Дверь" : "Глухая"} ${panel.width}`,
      kind: panel.kind === "door" ? "door" as const : "fixed" as const,
    }))
    const left = sketch.layout === "U" ? sketch.return?.panels[0]?.width : sketch.trapezoid?.leftAlong
    const right = sketch.layout === "U" ? sketch.right?.panels[0]?.width : sketch.trapezoid?.rightAlong
    return [
      ...front,
      { id: "return-0", label: `Глухая ${left ?? 0}, слева`, kind: "fixed" },
      { id: "right-0", label: `Глухая ${right ?? 0}, справа`, kind: "fixed" },
    ]
  }
  if (sketch.layout === "corner_slide") {
    const glass = cornerGlasses(sketch)
    const choices: GlassChoice[] = []
    if (glass.frontDoor != null) choices.push({ id: "front-door", label: `Дверь, фронт ${glass.frontDoor}`, kind: "door" })
    if (glass.sideDoor != null) choices.push({ id: "return-door", label: `Дверь, бок ${glass.sideDoor}`, kind: "door" })
    choices.push({ id: "front-fixed", label: `Глухая, фронт ${glass.frontFixed}`, kind: "fixed" })
    choices.push({ id: "return-fixed", label: `Глухая, бок ${glass.sideFixed}`, kind: "fixed" })
    return choices
  }
  const front = sketch.front.panels.map((panel, index) => ({
    id: `front-${index}`,
    label: `${panel.kind === "door" ? "Дверь" : "Глухая"} ${panel.width}`,
    kind: panel.kind === "door" ? "door" as const : "fixed" as const,
  }))
  const back = sketch.return?.panels[0]
  return back ? [...front, { id: "return-0", label: `Глухая ${back.width}, бок`, kind: "fixed" }] : front
}

/** Список для мастера: явный handles либо ручка по умолчанию на каждой двери. */
export function handlesOf(sketch: Sketch): HandleSpec[] {
  if (sketch.handles) return sketch.handles
  const sliding = sketch.layout === "slide_line" || sketch.layout === "corner_slide"
  const legacy = sketch.handle
  const base: Omit<HandleSpec, "target"> = {
    type: legacy?.type ?? (sliding ? "knob" : "horizontal"),
    length: legacy?.length ?? handleLimits.defaultLength,
    model: legacy?.model,
    edge_offset: legacy?.edge_offset ?? (sketch.layout === "corner_slide" ? cornerHandle.edgeOffsetMm : undefined),
    edge_manual: legacy?.edge_manual,
    center_height: legacy?.center_height ?? (sliding ? slideHandle.heightMm : handleLimits.centerHeight),
  }
  const doors = glassChoices(sketch).filter((choice) => choice.kind === "door")
  const list: HandleSpec[] = (sketch.layout === "corner_slide" ? doors : doors.slice(0, 1)).map((choice) => ({
    ...base,
    target: choice.id,
  }))
  const rail = sketch.towelRail
  if (rail?.on) {
    const fixed = glassChoices(sketch).find((choice) => choice.kind === "fixed" && (rail.side === "return" ? choice.id.startsWith("return") : !choice.id.startsWith("return")))
    const door = doors[0]
    list.push({
      target: rail.place === "door" ? (door?.id ?? "door") : (fixed?.id ?? "fixed"),
      type: "horizontal",
      length: rail.length,
      model: rail.model,
      edge_offset: rail.edge_offset,
      edge_manual: true,
      center_height: rail.center_height,
    })
  }
  return list
}

export function blankHandle(sketch: Sketch): HandleSpec {
  const choices = glassChoices(sketch)
  const door = choices.find((choice) => choice.kind === "door") ?? choices[0]
  const sliding = sketch.layout === "slide_line" || sketch.layout === "corner_slide"
  return {
    target: door?.id ?? "fixed",
    type: sliding ? "knob" : "horizontal",
    length: handleLimits.defaultLength,
    center_height: sliding ? slideHandle.heightMm : handleLimits.centerHeight,
  }
}
