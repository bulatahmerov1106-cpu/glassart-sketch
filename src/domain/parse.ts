import { examples, defaultSketch } from "@/domain/examples"
import { validate } from "@/domain/validate"
import type { HandleSpec, HandleType, Sketch } from "@/domain/types"

function asHandleType(value: unknown): HandleType {
  if (value === "knob" || value === "vertical" || value === "horizontal") return value
  return "horizontal"
}

function migrateHandle(raw: Partial<HandleSpec> & { type?: string; orientation?: string }): HandleSpec {
  return {
    target: raw.target ?? "front-0",
    type: asHandleType(raw.type),
    length: raw.length,
    model: raw.model,
    edge_offset: raw.edge_offset,
    edge_manual: raw.edge_manual,
    center_height: raw.center_height,
  }
}

export function parseSketch(raw: unknown): { sketch: Sketch | null; errors: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { sketch: null, errors: ["JSON должен быть объектом с полем layout."] }
  }
  const incoming = raw as Partial<Sketch>
  const layouts = ["L", "slide_line", "walkin", "corner_slide", "niche", "U", "trapezoid"]
  if (!layouts.includes(String(incoming.layout))) {
    return { sketch: null, errors: ["Поле layout: L, slide_line, walkin, corner_slide, niche, U или trapezoid."] }
  }
  const base = examples.find((item) => item.sketch.layout === incoming.layout)?.sketch ?? defaultSketch()
  const sketch: Sketch = {
    ...structuredClone(base),
    ...incoming,
    schema_version: "1.3",
    glass: { ...base.glass, ...incoming.glass },
    hardware: { ...base.hardware, ...incoming.hardware },
    front: {
      ...base.front,
      ...incoming.front,
      panels: incoming.front?.panels ?? base.front.panels,
    },
    return: incoming.return ?? (incoming.layout === "L" || incoming.layout === "corner_slide" || incoming.layout === "U" ? base.return : undefined),
    right: incoming.layout === "U" ? { panels: incoming.right?.panels ?? base.right?.panels ?? [] } : undefined,
    trapezoid: incoming.layout === "trapezoid" ? { leftAlong: incoming.trapezoid?.leftAlong ?? base.trapezoid?.leftAlong ?? 800, rightAlong: incoming.trapezoid?.rightAlong ?? base.trapezoid?.rightAlong ?? 800 } : undefined,
    corner: incoming.layout === "corner_slide" ? { ...base.corner, ...incoming.corner } : undefined,
    slide: incoming.layout === "slide_line" ? { ...base.slide!, ...incoming.slide } : undefined,
    handles: migrateHandleList(incoming, base),
    handle: incoming.handles || incoming.towelRail?.on
      ? undefined
      : { ...base.handle, ...incoming.handle, type: asHandleType(incoming.handle?.type ?? base.handle?.type) },
    towelRail: undefined,
    bar: { mode: "none", ...base.bar, ...incoming.bar },
    sheet: { ...base.sheet, ...incoming.sheet },
  }
  return { sketch, errors: validate(sketch).map((issue) => issue.message) }
}

function migrateHandleList(incoming: Partial<Sketch>, base: Sketch): HandleSpec[] | undefined {
  const rawList = (incoming.handles ?? []) as (Partial<HandleSpec> & { type?: string })[]
  const list = rawList.map((item) => migrateHandle(item))
  const rail = incoming.towelRail
  if (rail?.on) {
    list.push(migrateHandle({
      target: rail.place === "door" ? "door" : "fixed",
      type: "horizontal",
      length: rail.length,
      model: rail.model,
      edge_offset: rail.edge_offset,
      edge_manual: true,
      center_height: rail.center_height,
    }))
  }
  if (list.length) return list
  return base.handles
}
