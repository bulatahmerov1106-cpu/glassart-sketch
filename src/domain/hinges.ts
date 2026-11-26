import { hinges } from "@/config"

/**
 * Авточисло петель [Б].
 * n = 2; если ширина > 600, n += 1; если высота ≥ 2200, n = max(n, 3).
 * Шире 600 и высота ≥ 2200 одновременно дают 3, не 4.
 */
export function autoHingeCount(doorWidthMm: number, heightMm: number): number {
  let n = 2
  if (doorWidthMm > hinges.widthStepMm) n += 1
  if (heightMm >= hinges.heightMinThreeMm) n = Math.max(n, 3)
  return n
}

/** Высоты центров петель от пола. Крайние — в 300 мм от кромок. */
export function hingeZs(heightMm: number, count: number, offset: number = hinges.offsetFromEdgesMm): number[] {
  if (count <= 1) return [heightMm / 2]
  const low = offset
  const high = heightMm - offset
  if (count === 2) return [low, high]
  if (count === 3) return [low, heightMm / 2, high]
  const zs: number[] = []
  for (let i = 0; i < count; i++) zs.push(low + ((high - low) * i) / (count - 1))
  return zs
}
