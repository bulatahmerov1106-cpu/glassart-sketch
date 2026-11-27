/** Угловой стабилизатор стена–стекло: обе полки одной длины, в верхнем углу стыка. */

type P = { x: number; y: number; z: number }

export const stabilizerChannelMm = 260
export const stabilizerArmMm = 260

export function stabilizerParts(
  host: { a: P; b: P; width: number },
  h: number,
  perp: { x: number; y: number },
  awayFrom?: { x: number; y: number },
  armMm = stabilizerArmMm,
): { alongA: P; bend: P; armEnd: P } {
  const len = Math.hypot(host.b.x - host.a.x, host.b.y - host.a.y) || host.width || 1
  const ux = (host.b.x - host.a.x) / len
  const uy = (host.b.y - host.a.y) / len
  const span = len
  const margin = Math.min(22, Math.max(10, span * 0.08))
  const channel = Math.min(stabilizerChannelMm, Math.max(70, span - margin * 2))
  const farIsB = !awayFrom
    || Math.hypot(host.b.x - awayFrom.x, host.b.y - awayFrom.y) >= Math.hypot(host.a.x - awayFrom.x, host.a.y - awayFrom.y)
  const bendDist = farIsB ? span - margin : margin
  const startDist = farIsB ? bendDist - channel : bendDist + channel
  const at = (d: number): P => ({ x: host.a.x + ux * d, y: host.a.y + uy * d, z: h + 8 })
  const bend = at(bendDist)
  const alongA = at(startDist)
  const arm = Math.hypot(perp.x, perp.y) || 1
  const reach = Math.min(Math.max(80, armMm), stabilizerArmMm)
  const armEnd = {
    x: bend.x + (perp.x / arm) * reach,
    y: bend.y + (perp.y / arm) * reach,
    z: bend.z,
  }
  return { alongA, bend, armEnd }
}

/** Перпендикуляр от стекла внутрь душевой. */
export function inwardPerp(host: { a: P; b: P; width: number }, interior: { x: number; y: number }): { x: number; y: number } {
  const len = host.width || Math.hypot(host.b.x - host.a.x, host.b.y - host.a.y) || 1
  const ux = (host.b.x - host.a.x) / len
  const uy = (host.b.y - host.a.y) / len
  const n1 = { x: -uy, y: ux }
  const n2 = { x: uy, y: -ux }
  const mid = { x: (host.a.x + host.b.x) / 2, y: (host.a.y + host.b.y) / 2 }
  const toward = { x: interior.x - mid.x, y: interior.y - mid.y }
  const intoRoom = n1.x * toward.x + n1.y * toward.y
  return intoRoom > 0 ? n1 : n2
}
