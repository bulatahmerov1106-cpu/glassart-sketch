import { autoPanels } from "@/domain/panels"
import { defaultSketch } from "@/domain/examples"
import { validate } from "@/domain/validate"
import type { BarAngle, Finish, HandleType, Leaf, Panel, Side, Sketch, Swing, Tint } from "@/domain/types"

/** Разбирает входной JSON и дополняет пропущенные ветки значениями по умолчанию. */
export function parseSketch(raw: unknown): { sketch: Sketch | null; errors: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { sketch: null, errors: ["JSON должен быть объектом с полем form."] }
  }
  try {
    const sketch = normalize(raw as Record<string, unknown>)
    return { sketch, errors: validate(sketch) }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось прочитать JSON."
    return { sketch: null, errors: [message] }
  }
}

function normalize(raw: Record<string, unknown>): Sketch {
  const base = defaultSketch()
  const form = pick(raw.form, ["corner-swing", "inline-sliding", "walk-in"], base.form)
  const dims = asRecord(raw.dimensions)
  const widthMm = num(raw.widthMm ?? dims?.widthMm, base.widthMm)
  const depthMm = num(raw.depthMm ?? dims?.depthMm, base.depthMm)
  const heightMm = num(raw.heightMm ?? dims?.heightMm, base.heightMm)
  const cornerRaw = asRecord(raw.corner)
  const slidingRaw = asRecord(raw.sliding)
  const walkRaw = asRecord(raw.walkIn)
  const handleRaw = asRecord(raw.handle)
  const glassRaw = asRecord(raw.glass)

  const sketch: Sketch = {
    id: typeof raw.id === "string" ? raw.id : undefined,
    form,
    widthMm,
    depthMm,
    heightMm,
    corner: {
      front: readLeaf(cornerRaw?.front, base.corner.front),
      side: readLeaf(cornerRaw?.side, base.corner.side),
    },
    sliding: {
      movingCount: num(slidingRaw?.movingCount, base.sliding.movingCount) === 2 ? 2 : 1,
      position: pick(slidingRaw?.position, ["side", "centre"], base.sliding.position),
      doorSide: pick(slidingRaw?.doorSide, ["left", "right"], base.sliding.doorSide) as Side,
      slideDirection: pick(slidingRaw?.slideDirection, ["left", "right", "apart"], base.sliding.slideDirection),
      panels: readPanels(slidingRaw?.panels),
      barAngle: readBar(slidingRaw?.barAngle, base.sliding.barAngle),
      barLengthMm: num(slidingRaw?.barLengthMm, base.sliding.barLengthMm),
    },
    walkIn: {
      wallSide: pick(walkRaw?.wallSide, ["left", "right"], base.walkIn.wallSide) as Side,
      barAngle: (readBar(walkRaw?.barAngle, base.walkIn.barAngle) ?? 90) as BarAngle,
      barLengthMm: num(walkRaw?.barLengthMm, base.walkIn.barLengthMm),
    },
    finish: pick(raw.finish, ["chrome", "black", "gold", "satin", "white"], base.finish) as Finish,
    handle: {
      type: pick(handleRaw?.type, ["none", "bar", "knob", "square"], base.handle.type) as HandleType,
      lengthMm: num(handleRaw?.lengthMm, base.handle.lengthMm),
    },
    glass: {
      thicknessMm: ([6, 8, 10] as const).includes(num(glassRaw?.thicknessMm, base.glass.thicknessMm) as 6 | 8 | 10)
        ? (num(glassRaw?.thicknessMm, base.glass.thicknessMm) as 6 | 8 | 10)
        : base.glass.thicknessMm,
      tint: pick(
        glassRaw?.tint,
        ["clear", "ultra-clear", "bronze", "graphite", "frosted"],
        base.glass.tint,
      ) as Tint,
    },
  }
  if (!sketch.sliding.panels.length) sketch.sliding.panels = autoPanels(sketch)
  return sketch
}

function readLeaf(raw: unknown, fallback: Leaf): Leaf {
  const o = asRecord(raw)
  if (!o) return { ...fallback }
  return {
    role: pick(o.role, ["door", "fixed"], fallback.role),
    hingeSide: pick(o.hingeSide, ["wall", "corner"], fallback.hingeSide),
    swing: pick(o.swing, ["out", "in"], fallback.swing) as Swing,
    barAngle: readBar(o.barAngle, fallback.barAngle),
    barLengthMm: num(o.barLengthMm, fallback.barLengthMm),
  }
}

function readPanels(raw: unknown): Panel[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const o = asRecord(item)
    if (!o) return []
    const role = o.role === "door" || o.role === "fixed" ? o.role : null
    const widthMm = num(o.widthMm, NaN)
    if (!role || !Number.isFinite(widthMm)) return []
    return [{ role, widthMm }]
  })
}

function readBar(raw: unknown, fallback: BarAngle | null): BarAngle | null {
  if (raw === null) return null
  if (raw === 90 || raw === 45 || raw === 180) return raw
  return fallback
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  return raw as Record<string, unknown>
}

function num(raw: unknown, fallback: number): number {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN
  return Number.isFinite(value) ? value : fallback
}

function pick<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}
