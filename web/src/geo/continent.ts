import type { Vec } from '../types'

// ---------------------------------------------------------------------------
// 架空大陸。
// 特定の実在地形には寄せない。海名・地名・山などの装飾は置かない。
// 背景なので、輪郭は「国っぽい多角形」に見える程度の凹凸に留める。
// ---------------------------------------------------------------------------

export const CONTINENT: Vec[] = [
  { x: 21, y: 22 },
  { x: 33, y: 13 },
  { x: 51, y: 9 },
  { x: 70, y: 11 },
  { x: 88, y: 7 },
  { x: 107, y: 11 },
  { x: 125, y: 15 },
  { x: 138, y: 24 },
  { x: 146, y: 34 },
  { x: 143, y: 44 },
  { x: 134, y: 49 },
  { x: 140, y: 57 },
  { x: 131, y: 66 },
  { x: 116, y: 69 },
  { x: 105, y: 76 },
  { x: 89, y: 80 },
  { x: 71, y: 82 },
  { x: 55, y: 79 },
  { x: 41, y: 72 },
  { x: 30, y: 62 },
  { x: 22, y: 51 },
  { x: 17, y: 39 },
  { x: 17, y: 28 },
]

/** 海の飾り。動かない。 */
export const ISLANDS: Vec[][] = [
  [
    { x: 149, y: 66 },
    { x: 154, y: 68 },
    { x: 152, y: 73 },
    { x: 146, y: 71 },
  ],
  [
    { x: 133, y: 78 },
    { x: 139, y: 79 },
    { x: 137, y: 84 },
    { x: 131, y: 82 },
  ],
  [
    { x: 8, y: 60 },
    { x: 13, y: 62 },
    { x: 10, y: 66 },
    { x: 6, y: 64 },
  ],
]

/**
 * 国スロットの既定位置。国の数が増減しても、既にある国の席は動かない。
 * どの接頭辞（先頭 n 個）を取っても大陸内に散らばるように並べてある。
 */
export const SEED_PRESETS: Vec[] = [
  { x: 80, y: 42 },
  { x: 49, y: 34 },
  { x: 111, y: 32 },
  { x: 74, y: 65 },
  { x: 36, y: 55 },
  { x: 120, y: 55 },
  { x: 62, y: 19 },
  { x: 99, y: 17 },
  { x: 47, y: 68 },
  { x: 128, y: 41 },
]

export const MAX_COUNTRIES = SEED_PRESETS.length

export function polygonPath(poly: Vec[]): string {
  if (poly.length === 0) return ''
  return poly.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(2) + ' ' + p.y.toFixed(2)).join(' ') + ' Z'
}

export function pointInPolygon(p: Vec, poly: Vec[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function nearestOnSegment(p: Vec, a: Vec, b: Vec): Vec {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return a
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  return { x: a.x + dx * t, y: a.y + dy * t }
}

/** 大陸の外に出た点を、内側にわずかに寄せた縁へ引き戻す。 */
export function clampToContinent(p: Vec, inset = 2.5): Vec {
  if (pointInPolygon(p, CONTINENT)) return p
  let best: Vec = p
  let bestDist = Infinity
  for (let i = 0, j = CONTINENT.length - 1; i < CONTINENT.length; j = i++) {
    const q = nearestOnSegment(p, CONTINENT[j], CONTINENT[i])
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2
    if (d < bestDist) {
      bestDist = d
      best = q
    }
  }
  const cx = 80
  const cy = 44
  const vx = cx - best.x
  const vy = cy - best.y
  const len = Math.hypot(vx, vy) || 1
  return { x: best.x + (vx / len) * inset, y: best.y + (vy / len) * inset }
}
