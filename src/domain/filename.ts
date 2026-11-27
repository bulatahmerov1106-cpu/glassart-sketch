import { slidingOverall } from "@/domain/resolve"
import type { Sketch } from "@/domain/types"

export function viewName(sketch: Sketch): string {
  if (sketch.layout === "L") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const depth = sketch.return?.panels[0]?.width ?? 0
    return `G90_${front}x${depth}_h${sketch.height}_view`
  }
  if (sketch.layout === "corner_slide") {
    const front = sketch.front.panels[0]?.width ?? 0
    const side = sketch.return?.panels[0]?.width ?? 0
    return `CORNER_${front}x${side}_h${sketch.height}_view`
  }
  if (sketch.layout === "niche") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    return `NICHE_${front}_h${sketch.height}_view`
  }
  if (sketch.layout === "U") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    const left = sketch.return?.panels[0]?.width ?? 0
    const right = sketch.right?.panels[0]?.width ?? 0
    return `U_${front}x${left}x${right}_h${sketch.height}_view`
  }
  if (sketch.layout === "trapezoid") {
    const front = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
    return `TRAP_${sketch.trapezoid?.leftAlong ?? 0}x${sketch.trapezoid?.rightAlong ?? 0}x${front}_h${sketch.height}_view`
  }
  if (sketch.layout === "walkin") {
    const code = sketch.bar?.mode === "wall_45" ? "WALK45" : "WALK90"
    const width = sketch.front.panels[0]?.width ?? 0
    return `${code}_${width}_d${sketch.bar?.wall_distance ?? 0}_h${sketch.height}_view`
  }
  return `SLIDE_${slidingOverall(sketch) ?? 0}_h${sketch.height}_view`
}
