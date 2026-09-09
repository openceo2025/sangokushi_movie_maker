import { buildCountryStates, makePlacementKey, placementAt, sortKeys, stepKey } from './render/scene'
import { uid } from './tracks'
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
} from './types'

// ---------------------------------------------------------------------------
// 編集はすべて「今のシーク位置に打つ」。
// ここに書いてある関数以外の経路で時間を指定させない。
// ---------------------------------------------------------------------------

export type PlaceTarget = { type: 'warlord' | 'event'; id: string }

function resolveCountryKeyAt(country: Country, t: number): CountryKey {
  const keys = sortKeys(country.keys)
  const cur = stepKey(keys, t)
  return { ...cur, t }
}

export function upsertCountryKey(
  project: Project,
  countryId: string,
  t: number,
  patch: Partial<Omit<CountryKey, 't'>>,
): Project {
  const countries = project.countries.map((c) => {
    if (c.id !== countryId) return c
    const base = resolveCountryKeyAt(c, t)
    const merged: CountryKey = { ...base, ...patch, t }
    const keys = c.keys.filter((k) => k.t !== t)
    return { ...c, keys: sortKeys([...keys, merged]) }
  })
  return { ...project, countries }
}

/** その時点の指定を取り消す。前のキーを引き継ぐ状態に戻る。 */
export function removeCountryKey(project: Project, countryId: string, t: number): Project {
  const countries = project.countries.map((c) => {
    if (c.id !== countryId) return c
    const keys = c.keys.filter((k) => k.t !== t)
    if (keys.length === 0) return c
    // 先頭キーは 0 に固定しておく（0 より前を引き継げないため）。
    const sorted = sortKeys(keys)
    if (sorted[0].t > 0) sorted[0] = { ...sorted[0], t: 0 }
    return { ...c, keys: sorted }
  })
  return { ...project, countries }
}

export function countryHasKeyAt(project: Project, countryId: string, t: number): boolean {
  const c = project.countries.find((x) => x.id === countryId)
  return !!c && c.keys.some((k) => k.t === t)
}

export function addWarlord(project: Project): { project: Project; id: string } {
  const id = uid('w')
  const w: Warlord = {
    id,
    name: '武将' + (project.warlords.length + 1),
    detail: '',
    icon: null,
    start: 0,
    end: project.stepCount,
    keys: [],
  }
  return { project: { ...project, warlords: [...project.warlords, w] }, id }
}

export function updateWarlord(project: Project, id: string, patch: Partial<Warlord>): Project {
  return {
    ...project,
    warlords: project.warlords.map((w) => (w.id === id ? { ...w, ...patch } : w)),
  }
}

export function removeWarlord(project: Project, id: string): Project {
  return {
    ...project,
    warlords: project.warlords.filter((w) => w.id !== id),
    relations: project.relations.filter((r) => r.a !== id && r.b !== id),
  }
}

function upsertKey(keys: PlacementKey[], key: PlacementKey): PlacementKey[] {
  return sortKeys([...keys.filter((k) => k.t !== key.t), key])
}

/** プレビュー上の座標を、その時点の国のローカル座標として書き込む。 */
export function placeAt(
  project: Project,
  target: PlaceTarget,
  t: number,
  pos: Vec,
  size?: number,
): Project {
  const step = Math.floor(t)
  const states = buildCountryStates(project, step)
  const map = new Map(states.map((c) => [c.id, c]))
  const list = target.type === 'warlord' ? project.warlords : project.events
  const item = list.find((x) => x.id === target.id)
  if (!item) return project
  const current = item.keys.length ? placementAt(item.keys, step, map).size : 1
  const key = makePlacementKey(pos, step, size ?? current, states)
  const keys = upsertKey(item.keys, key)
  if (target.type === 'warlord') {
    return updateWarlord(project, target.id, { keys })
  }
  return {
    ...project,
    events: project.events.map((e) => (e.id === target.id ? { ...e, keys } : e)),
  }
}

export function setSizeAt(project: Project, target: PlaceTarget, t: number, size: number): Project {
  const step = Math.floor(t)
  const states = buildCountryStates(project, step)
  const map = new Map(states.map((c) => [c.id, c]))
  const list = target.type === 'warlord' ? project.warlords : project.events
  const item = list.find((x) => x.id === target.id)
  if (!item || item.keys.length === 0) return project
  const { pos } = placementAt(item.keys, step, map)
  return placeAt(project, target, step, pos, size)
}

export function removeKeyAt(project: Project, target: PlaceTarget, t: number): Project {
  const step = Math.floor(t)
  const list = target.type === 'warlord' ? project.warlords : project.events
  const item = list.find((x) => x.id === target.id)
  if (!item || item.keys.length <= 1) return project
  const keys = item.keys.filter((k) => k.t !== step)
  if (keys.length === item.keys.length) return project
  if (target.type === 'warlord') return updateWarlord(project, target.id, { keys })
  return {
    ...project,
    events: project.events.map((e) => (e.id === target.id ? { ...e, keys } : e)),
  }
}

export function hasKeyAt(project: Project, target: PlaceTarget, t: number): boolean {
  const list = target.type === 'warlord' ? project.warlords : project.events
  const item = list.find((x) => x.id === target.id)
  return !!item && item.keys.some((k) => k.t === Math.floor(t))
}

export function addEvent(
  project: Project,
  kind: EventKind,
  t: number,
  pos: Vec,
): { project: Project; id: string } {
  const step = Math.floor(t)
  const states = buildCountryStates(project, step)
  const id = uid('e')
  const ev: MapEvent = {
    id,
    kind,
    label: '',
    start: step,
    end: project.stepCount,
    keys: [makePlacementKey(pos, step, 1, states)],
  }
  return { project: { ...project, events: [...project.events, ev] }, id }
}

export function updateEvent(project: Project, id: string, patch: Partial<MapEvent>): Project {
  return { ...project, events: project.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }
}

export function removeEvent(project: Project, id: string): Project {
  return { ...project, events: project.events.filter((e) => e.id !== id) }
}

export function addRelation(
  project: Project,
  a: string,
  b: string,
  kind: RelationKind,
  t: number,
): Project {
  const wa = project.warlords.find((w) => w.id === a)
  const wb = project.warlords.find((w) => w.id === b)
  if (!wa || !wb || a === b) return project
  const start = Math.floor(t)
  // 既定ではどちらかが退場するまで続く。
  const end = Math.max(start + 1, Math.min(wa.end, wb.end))
  return {
    ...project,
    relations: [...project.relations, { id: uid('r'), a, b, kind, start, end }],
  }
}

export function updateRelation(
  project: Project,
  id: string,
  patch: Partial<{ start: number; end: number; kind: RelationKind }>,
): Project {
  return {
    ...project,
    relations: project.relations.map((r) => (r.id === id ? { ...r, ...patch } : r)),
  }
}

export function removeRelation(project: Project, id: string): Project {
  return { ...project, relations: project.relations.filter((r) => r.id !== id) }
}
