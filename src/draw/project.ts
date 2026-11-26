import { projection } from "@/config"
import { type Vec2, type Vec3 } from "@/draw/vec"

/**
 * Кабинетная проекция.
 * Ось X модели — вправо по листу, ось Y — вверх, ось Z — в глубину
 * (на листе вверх-влево под углом projection.angleDeg, длины × K).
 * Координаты листа: X вправо, Y вниз, миллиметры листа.
 */
export function project(p: Vec3, origin: Vec2, scale: number): Vec2 {
  const rad = (projection.angleDeg * Math.PI) / 180
  const k = projection.k
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return {
    x: origin.x + scale * (p.x - p.z * k * c),
    y: origin.y - scale * (p.y + p.z * k * s),
  }
}
