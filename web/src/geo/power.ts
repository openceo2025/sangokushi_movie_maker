import type { Vec } from '../types'

// ---------------------------------------------------------------------------
// 重み付きボロノイ（パワーダイアグラム）で国境をつくる。
//
//  * 境界は必ず直線 -> web で軽い
//  * 大陸の輪郭で切るので、四角や三角ではなく「国っぽい」多角形になる
//  * 国の数が変わっても、席（シード）の追加・削除と重みの変化だけなので
//    境界が飛ばずに連続して動く
//  * 勢力 = 重み。強い国の領土がそのまま広がる
// ---------------------------------------------------------------------------

export interface Seed {
  pos: Vec
  weight: number
}

/** a*x + b*y <= c の側だけを残す（Sutherland-Hodgman）。 */
export function clipHalfPlane(poly: Vec[], a: number, b: number, c: number): Vec[] {
  if (poly.length === 0) return poly
  const out: Vec[] = []
  const EPS = 1e-9
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const dp = a * p.x + b * p.y - c
    const dq = a * q.x + b * q.y - c
    const pIn = dp <= EPS
    const qIn = dq <= EPS
    if (pIn) out.push(p)
    if (pIn !== qIn) {
      const t = dp / (dp - dq)
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
    }
  }
  return out
}

/** 各シードのセルを大陸ポリゴンで切って返す。weight が極端に低いセルは空になる。 */
export function powerCells(boundary: Vec[], seeds: Seed[]): Vec[][] {
  return seeds.map((si) => {
    let cell = boundary
    for (const sj of seeds) {
      if (sj === si) continue
      const a = 2 * (sj.pos.x - si.pos.x)
      const b = 2 * (sj.pos.y - si.pos.y)
      const c =
        sj.pos.x * sj.pos.x + sj.pos.y * sj.pos.y - sj.weight -
        (si.pos.x * si.pos.x + si.pos.y * si.pos.y) + si.weight
      if (Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9) {
        if (c < 0) return []
        continue
      }
      cell = clipHalfPlane(cell, a, b, c)
      if (cell.length < 3) return []
    }
    return cell
  })
}

export function polygonArea(poly: Vec[]): number {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y)
  }
  return Math.abs(s) / 2
}

export function polygonCentroid(poly: Vec[]): Vec {
  let cx = 0
  let cy = 0
  let a = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j].x * poly[i].y - poly[i].x * poly[j].y
    cx += (poly[j].x + poly[i].x) * f
    cy += (poly[j].y + poly[i].y) * f
    a += f
  }
  if (Math.abs(a) < 1e-9) {
    return poly.length ? poly[0] : { x: 0, y: 0 }
  }
  return { x: cx / (3 * a), y: cy / (3 * a) }
}

/**
 * 勢力(0..100)と存在度(0..1)から重みへ。
 * 存在度が 0 に向かうと重みが大きく負に振れるので、国は「消える」のではなく
 * 縮んで消滅する。国の数が変わっても絵が飛ばない。
 */
export const WEIGHT_SCALE = 900
/** 退場するときの押し下げ幅。大きすぎると領土が一瞬で消えるので、隣国との距離の二乗と同程度にする。 */
const VANISH = 2600

export function seedWeight(power: number, existence: number): number {
  const p = Math.max(0, Math.min(100, power)) / 100
  const e = Math.max(0, Math.min(1, existence))
  const grow = p * e
  return grow * grow * WEIGHT_SCALE - (1 - e) * (1 - e) * VANISH
}
