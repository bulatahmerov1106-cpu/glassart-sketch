import { examples, defaultSketch } from "@/domain/examples"
import { validate } from "@/domain/validate"
import type { Sketch } from "@/domain/types"

export function parseSketch(raw: unknown): { sketch: Sketch | null; errors: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { sketch: null, errors: ["JSON должен быть объектом с полем layout."] }
  }
  const incoming = raw as Partial<Sketch>
  if (incoming.layout !== "L" && incoming.layout !== "slide_line" && incoming.layout !== "walkin" && incoming.layout !== "corner_slide") {
    return { sketch: null, errors: ["Поле layout: L, slide_line, walkin или corner_slide."] }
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
    return: incoming.return ?? (incoming.layout === "L" || incoming.layout === "corner_slide" ? base.return : undefined),
    corner: incoming.layout === "corner_slide" ? { ...base.corner, ...incoming.corner } : undefined,
    slide: incoming.layout === "slide_line" ? { ...base.slide!, ...incoming.slide } : undefined,
    handles: incoming.handles ?? base.handles,
    handle: incoming.handles ? undefined : { type: "horizontal", ...base.handle, ...incoming.handle },
    bar: { mode: "none", ...base.bar, ...incoming.bar },
    sheet: { ...base.sheet, ...incoming.sheet },
  }
  return { sketch, errors: validate(sketch).map((issue) => `${issue.code}: ${issue.message}`) }
}
