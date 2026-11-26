export type Vec3 = { x: number; y: number; z: number }
export type Vec2 = { x: number; y: number }

export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
export const v2 = (x: number, y: number): Vec2 => ({ x, y })

export function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }
}
export function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}
export function mul3(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s }
}
export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}
export function len3(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z)
}
export function norm3(a: Vec3): Vec3 {
  const l = len3(a) || 1
  return mul3(a, 1 / l)
}
export function dist3(a: Vec3, b: Vec3): number {
  return len3(sub3(a, b))
}
export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

export function add2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y }
}
export function sub2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y }
}
export function mul2(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s }
}
export function len2(a: Vec2): number {
  return Math.hypot(a.x, a.y)
}
export function norm2(a: Vec2): Vec2 {
  const l = len2(a) || 1
  return mul2(a, 1 / l)
}
