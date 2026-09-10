// ---------------------------------------------------------------------------
// Data model
//
// 時間は「ステップ番号」だけで表す。カレンダーUIは持たない。
// 編集は常に「今のシーク位置に打つ」で、それ以外の時間指定手段を作らない。
// ---------------------------------------------------------------------------

export const STAGE_W = 160
export const STAGE_H = 90

export type Granularity = 'day' | 'month' | 'year' | 'decade' | 'century'

export interface Vec {
  x: number
  y: number
}

/** end は排他。[start, end) をカバーする。 */
export interface Segment {
  id: string
  start: number
  end: number
}

export interface EraSegment extends Segment {
  name: string
}

export interface CaptionSegment extends Segment {
  text: string
}

export interface CountryKey {
  t: number
  active: boolean
  name: string
  color: string
  power: number
  /** 任意。国名の上に小さく出る。 */
  icon: string | null
  /** 未指定ならスロットのプリセット位置を使う。 */
  seed: Vec | null
}

export interface Country {
  id: string
  /** 0..9。プリセット配置の固定席。国が増減しても他国が動かないための仕組み。 */
  slot: number
  keys: CountryKey[]
}

/**
 * 配置キー。所属国のローカル座標で持つので、国境が動いても写像的に追随する。
 * anchor が null（未開の地）のときは abs をそのまま使う。
 */
export interface PlacementKey {
  t: number
  anchor: string | null
  local: Vec
  abs: Vec
  size: number
}

export interface Warlord {
  id: string
  name: string
  detail: string
  icon: string | null
  start: number
  end: number
  keys: PlacementKey[]
}

export type EventKind = 'battle' | 'alliance' | 'incident'

export interface MapEvent {
  id: string
  kind: EventKind
  label: string
  start: number
  end: number
  keys: PlacementKey[]
}

export type RelationKind =
  | 'friendly'
  | 'hostile'
  | 'mutual'
  | 'severed'
  | 'affection'
  | 'respect'
  | 'trust'
  | 'support'
  | 'hate'
  | 'dependence'
  | 'unrequited'

export interface Relation {
  /** 片方向のときは a -> b。 */
  id: string
  a: string
  b: string
  kind: RelationKind
  start: number
  end: number
}

/** 再生速度。t の位置から次のキー直前まで適用する。 */
export interface DurationKey {
  t: number
  /** 1ステップにかける秒数。小さいほど速い。 */
  seconds: number
}

export interface Project {
  id: string
  version: 1
  title: string
  granularity: Granularity
  startYear: number
  startMonth: number
  startDay: number
  stepCount: number
  /** 1ステップを何秒かけて再生するか。 */
  stepSeconds: number
  /** 新しい作品で使う再生速度キー。旧作品では未設定でも stepSeconds を使う。 */
  durationKeys?: DurationKey[]
  /** 常に [0, stepCount) を隙間なく覆う。 */
  eras: EraSegment[]
  captions: CaptionSegment[]
  countries: Country[]
  warlords: Warlord[]
  events: MapEvent[]
  relations: Relation[]
  updatedAt: number
}

export interface RelationSpec {
  label: string
  icon: string
  directed: boolean
  color: string
}

export const RELATION_SPECS: Record<RelationKind, RelationSpec> = {
  friendly: { label: '友好', icon: '🤝', directed: false, color: '#4b8ef0' },
  hostile: { label: '対立', icon: '⚔︎', directed: false, color: '#b52f2a' },
  mutual: { label: '両想い', icon: '💞', directed: false, color: '#e05fa0' },
  severed: { label: '絶縁', icon: '🚫', directed: false, color: '#8b93a1' },
  affection: { label: '好意', icon: '💗', directed: true, color: '#e05fa0' },
  respect: { label: '尊敬', icon: '🎖', directed: true, color: '#c08a2b' },
  trust: { label: '信頼', icon: '🔗', directed: true, color: '#2f9e6e' },
  support: { label: '支援', icon: '🫱', directed: true, color: '#37a97c' },
  hate: { label: 'ヘイト', icon: '💢', directed: true, color: '#e2483c' },
  dependence: { label: '依存', icon: '🪢', directed: true, color: '#8b5cf6' },
  unrequited: { label: '片思い', icon: '💘', directed: true, color: '#e07fb0' },
}

export const RELATION_ORDER: RelationKind[] = [
  'friendly',
  'hostile',
  'mutual',
  'severed',
  'affection',
  'respect',
  'trust',
  'support',
  'hate',
  'dependence',
  'unrequited',
]

export const EVENT_SPECS: Record<EventKind, { label: string; icon: string; color: string }> = {
  battle: { label: '争い', icon: '⚔', color: '#e2483c' },
  alliance: { label: '同盟', icon: '🤝', color: '#2f9e6e' },
  incident: { label: '事件', icon: '❗', color: '#e0a020' },
}

export const COUNTRY_PALETTE = [
  '#d2564b',
  '#3f7fe0',
  '#3f9f74',
  '#d99a2b',
  '#8b5cf6',
  '#e0699f',
  '#2fa3ad',
  '#a3762f',
  '#6b7f9e',
  '#7a9e3f',
]
