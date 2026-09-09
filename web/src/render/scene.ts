import { CONTINENT, SEED_PRESETS, clampToContinent, pointInPolygon } from '../geo/continent'
import { polygonArea, polygonCentroid, powerCells, seedWeight } from '../geo/power'
import { segmentAt } from '../tracks'
import { timeBadges } from '../time'
import type {
  Country,
  CountryKey,
  EventKind,
  MapEvent,
  PlacementKey,
  Project,
  RelationKind,
  Vec,
  Warlord,
} from '../types'

// ---------------------------------------------------------------------------
// ある「連続時刻」における画面の中身をまるごと計算する。
// エディタのプレビューもプレイヤーも、同じ関数の出力だけを描く。
//
// 補完のきまり
//   名前・色・登場中かどうか : 前のキーを引き継ぐ（段階的）
//   勢力・位置・大きさ       : 線形補完（絵が飛ばないように）
// ---------------------------------------------------------------------------

export interface CountryState {
  id: string
  slot: number
  name: string
  color: string
  power: number
  icon: string | null
  seed: Vec
  existence: number
  cell: Vec[]
  area: number
  /** ローカル座標の基準になる長さ。国の大きさに比例する。 */
  scale: number
  centroid: Vec
}

export interface WarlordState {
  id: string
  name: string
  detail: string
  icon: string | null
  pos: Vec
  size: number
  opacity: number
  countryId: string | null
}

export interface EventState {
  id: string
  kind: EventKind
  label: string
  pos: Vec
  size: number
  opacity: number
}

export interface RelationState {
  id: string
  kind: RelationKind
  from: Vec
  to: Vec
  mid: Vec
  opacity: number
}

export interface Scene {
  time: number
  era: string
  caption: string
  upper: string
  unit: string
  countries: CountryState[]
  warlords: WarlordState[]
  events: EventState[]
  relations: RelationState[]
}

function smoothstep(u: number): number {
  const x = Math.max(0, Math.min(1, u))
  return x * x * (3 - 2 * x)
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u
}

export function sortKeys<T extends { t: number }>(keys: T[]): T[] {
  return [...keys].sort((a, b) => a.t - b.t)
}

/** 段階的な値。最初のキーより前は最初のキーの値を使う。 */
export function stepKey<T extends { t: number }>(keys: T[], t: number): T {
  let cur = keys[0]
  for (const k of keys) if (k.t <= t) cur = k
  return cur
}

/** 国が生まれる・滅びるのは、領土がじわっと動くので少し長め。 */
const COUNTRY_FADE = 1.6
/** 人物や出来事の出入りは短く。 */
const FADE = 0.8

export function existenceAt(keys: CountryKey[], t: number): number {
  if (keys.length === 0) return 0
  const half = COUNTRY_FADE / 2
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1].active ? 1 : 0
    const b = keys[i].active ? 1 : 0
    if (a === b) continue
    const bt = keys[i].t
    if (t > bt - half && t < bt + half) {
      return lerp(a, b, smoothstep((t - (bt - half)) / COUNTRY_FADE))
    }
  }
  return stepKey(keys, t).active ? 1 : 0
}

export function spanOpacity(start: number, end: number, t: number): number {
  if (t <= start - FADE / 2 || t >= end + FADE / 2) return 0
  const inFade = smoothstep((t - (start - FADE / 2)) / FADE)
  const outFade = 1 - smoothstep((t - (end - FADE / 2)) / FADE)
  return Math.max(0, Math.min(1, Math.min(inFade, outFade)))
}

export function countryStateAt(country: Country, t: number): Omit<CountryState, 'cell' | 'area' | 'scale' | 'centroid'> {
  const keys = sortKeys(country.keys)
  const cur = stepKey(keys, t)
  const preset = SEED_PRESETS[country.slot] ?? SEED_PRESETS[0]
  let power = cur.power
  let seed = cur.seed ?? preset
  const idx = keys.lastIndexOf(cur)
  const next = keys[idx + 1]
  if (next && t > cur.t && next.t > cur.t) {
    const u = Math.max(0, Math.min(1, (t - cur.t) / (next.t - cur.t)))
    const nextSeed = next.seed ?? preset
    power = lerp(cur.power, next.power, u)
    seed = { x: lerp(seed.x, nextSeed.x, u), y: lerp(seed.y, nextSeed.y, u) }
  }
  return {
    id: country.id,
    slot: country.slot,
    name: cur.name,
    color: cur.color,
    power,
    icon: cur.icon ?? null,
    seed,
    existence: existenceAt(keys, t),
  }
}

export function buildCountryStates(project: Project, t: number): CountryState[] {
  const base = project.countries.map((c) => countryStateAt(c, t))
  const seeds = base.map((b) => ({ pos: b.seed, weight: seedWeight(b.power, b.existence) }))
  const cells = powerCells(CONTINENT, seeds)
  return base.map((b, i) => {
    const cell = b.existence > 0.02 ? cells[i] : []
    const area = cell.length >= 3 ? polygonArea(cell) : 0
    return {
      ...b,
      cell,
      area,
      scale: Math.max(6, Math.sqrt(Math.max(area, 1))),
      centroid: cell.length >= 3 ? polygonCentroid(cell) : b.seed,
    }
  })
}

/**
 * 領土の重心を基準にする。国が広がったり隣国が消えたりして領土がずれると、
 * そこに住んでいる人物も一緒にずれる。
 */
function keyWorld(key: PlacementKey, states: Map<string, CountryState>): Vec {
  const c = key.anchor ? states.get(key.anchor) : undefined
  if (c && c.existence > 0.05 && c.area > 1) {
    return { x: c.centroid.x + key.local.x * c.scale, y: c.centroid.y + key.local.y * c.scale }
  }
  return key.abs
}

/**
 * 配置キーの補完。
 * キーごとに「どの国のどのあたり」で覚えているので、国が動けば一緒に動くし、
 * 別の国のキーへ渡るときはその間を直線で移る（＝国境をまたいで移籍する）。
 */
export function placementAt(
  keys: PlacementKey[],
  t: number,
  states: Map<string, CountryState>,
): { pos: Vec; size: number } {
  const sorted = sortKeys(keys)
  if (sorted.length === 0) return { pos: { x: 80, y: 45 }, size: 1 }
  if (sorted.length === 1 || t <= sorted[0].t) {
    return { pos: clampToContinent(keyWorld(sorted[0], states)), size: sorted[0].size }
  }
  const last = sorted[sorted.length - 1]
  if (t >= last.t) return { pos: clampToContinent(keyWorld(last, states)), size: last.size }
  let i = 0
  while (i < sorted.length - 1 && sorted[i + 1].t <= t) i++
  const a = sorted[i]
  const b = sorted[i + 1]
  const u = (t - a.t) / (b.t - a.t)
  const pa = keyWorld(a, states)
  const pb = keyWorld(b, states)
  return {
    pos: clampToContinent({ x: lerp(pa.x, pb.x, u), y: lerp(pa.y, pb.y, u) }),
    size: lerp(a.size, b.size, u),
  }
}

function countryAt(pos: Vec, states: CountryState[]): string | null {
  for (const c of states) {
    if (c.cell.length >= 3 && c.existence > 0.5 && pointInPolygon(pos, c.cell)) return c.id
  }
  return null
}

export function warlordStateAt(
  w: Warlord,
  t: number,
  states: CountryState[],
  map: Map<string, CountryState>,
): WarlordState {
  const { pos, size } = placementAt(w.keys, t, map)
  return {
    id: w.id,
    name: w.name,
    detail: w.detail,
    icon: w.icon,
    pos,
    size,
    opacity: spanOpacity(w.start, w.end, t),
    countryId: countryAt(pos, states),
  }
}

export function eventStateAt(e: MapEvent, t: number, map: Map<string, CountryState>): EventState {
  const { pos, size } = placementAt(e.keys, t, map)
  return {
    id: e.id,
    kind: e.kind,
    label: e.label,
    pos,
    size,
    opacity: spanOpacity(e.start, e.end, t),
  }
}

export function buildScene(project: Project, t: number): Scene {
  const clamped = Math.max(0, Math.min(t, project.stepCount - 0.001))
  const countries = buildCountryStates(project, clamped)
  const map = new Map(countries.map((c) => [c.id, c]))
  const warlords = project.warlords
    .map((w) => warlordStateAt(w, clamped, countries, map))
    .filter((w) => w.opacity > 0.01)
  const events = project.events
    .map((e) => eventStateAt(e, clamped, map))
    .filter((e) => e.opacity > 0.01)
  const byId = new Map(warlords.map((w) => [w.id, w]))
  const relations: RelationState[] = []
  for (const r of project.relations) {
    const op = spanOpacity(r.start, r.end, clamped)
    if (op <= 0.01) continue
    const a = byId.get(r.a)
    const b = byId.get(r.b)
    if (!a || !b) continue
    relations.push({
      id: r.id,
      kind: r.kind,
      from: a.pos,
      to: b.pos,
      mid: { x: (a.pos.x + b.pos.x) / 2, y: (a.pos.y + b.pos.y) / 2 },
      opacity: op * Math.min(a.opacity, b.opacity),
    })
  }
  const badges = timeBadges(project, clamped)
  const step = Math.floor(clamped)
  return {
    time: clamped,
    era: segmentAt(project.eras, step)?.name ?? '',
    caption: segmentAt(project.captions, step)?.text ?? '',
    upper: badges.upper,
    unit: badges.unit,
    countries,
    warlords,
    events,
    relations,
  }
}

/** プレビュー上に置かれた点を、その時点の所属国のローカル座標に変換して覚える。 */
export function makePlacementKey(
  pos: Vec,
  t: number,
  size: number,
  countries: CountryState[],
): PlacementKey {
  const host = countries.find(
    (c) => c.cell.length >= 3 && c.existence > 0.5 && pointInPolygon(pos, c.cell),
  )
  if (!host) {
    return { t, anchor: null, local: { x: 0, y: 0 }, abs: pos, size }
  }
  return {
    t,
    anchor: host.id,
    local: {
      x: (pos.x - host.centroid.x) / host.scale,
      y: (pos.y - host.centroid.y) / host.scale,
    },
    abs: pos,
    size,
  }
}
