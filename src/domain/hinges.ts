import { hingeInsetMm, hingeRules } from "@/config"

/** Число петель по правилам из config.ts. */
export function hingeCount(heightMm: number, widthMm: number): number {
  for (const rule of hingeRules) {
    if (heightMm <= rule.maxHeightMm && widthMm <= rule.maxWidthMm) return rule.count
  }
  return hingeRules[hingeRules.length - 1]?.count ?? 2
}

/** Высоты центров петель от пола, мм. */
export function hingeCenters(heightMm: number, count: number, inset = hingeInsetMm): number[] {
  if (count <= 1) return [heightMm / 2]
  const top = Math.min(inset, heightMm / 2 - 20)
  const bottom = Math.min(inset, heightMm / 2 - 20)
  const low = bottom
  const high = heightMm - top
  if (count === 2) return [low, high]
  const ys: number[] = []
  for (let i = 0; i < count; i++) {
    ys.push(low + ((high - low) * i) / (count - 1))
  }
  return ys
}
