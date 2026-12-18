import type { Granularity } from './types'

export const GRANULARITIES: { value: Granularity; label: string; hint: string }[] = [
  { value: 'day', label: '日', hint: '1日きざみ' },
  { value: 'month', label: '月', hint: '1か月きざみ' },
  { value: 'year', label: '年', hint: '1年きざみ' },
  { value: 'decade', label: '10年', hint: '10年きざみ' },
  { value: 'century', label: '100年', hint: '100年きざみ' },
]

export interface TimeOrigin {
  granularity: Granularity
  startYear: number
  startMonth: number
  startDay: number
}

export interface StepDate {
  year: number
  month: number
  day: number
}

/** ステップ番号 -> 暦。 */
export function stepToDate(origin: TimeOrigin, step: number): StepDate {
  const s = Math.floor(step)
  switch (origin.granularity) {
    case 'day': {
      const base = Date.UTC(origin.startYear, origin.startMonth - 1, origin.startDay)
      const d = new Date(base + s * 86400000)
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
    }
    case 'month': {
      const total = origin.startYear * 12 + (origin.startMonth - 1) + s
      return { year: Math.floor(total / 12), month: (total % 12) + 1, day: 1 }
    }
    case 'year':
      return { year: origin.startYear + s, month: 1, day: 1 }
    case 'decade':
      return { year: origin.startYear + s * 10, month: 1, day: 1 }
    case 'century':
      return { year: origin.startYear + s * 100, month: 1, day: 1 }
  }
}

export function centuryOf(year: number): number {
  return year > 0 ? Math.floor((year - 1) / 100) + 1 : Math.floor(year / 100)
}

export function decadeOf(year: number): number {
  return Math.floor(year / 10) * 10
}

/**
 * 左上（上位粒度）と右上（単位粒度）。再生中も編集中も常時出す。
 * 100年きざみのときは上位粒度が定義できないので、左上を「○世紀」にする。
 */
export function timeBadges(origin: TimeOrigin, step: number): { upper: string; unit: string } {
  const d = stepToDate(origin, step)
  switch (origin.granularity) {
    case 'day':
      return { upper: d.year + '年' + d.month + '月', unit: d.day + '日' }
    case 'month':
      return { upper: d.year + '年', unit: d.month + '月' }
    case 'year':
      return { upper: decadeOf(d.year) + '年代', unit: d.year + '年' }
    case 'decade':
      return { upper: centuryOf(d.year) + '世紀', unit: decadeOf(d.year) + '年代' }
    case 'century':
      return { upper: centuryOf(d.year) + '世紀', unit: '' }
  }
}

/** タイムライン目盛など、狭い場所で使う短いラベル。 */
export function shortLabel(origin: TimeOrigin, step: number): string {
  const d = stepToDate(origin, step)
  switch (origin.granularity) {
    case 'day':
      return d.month + '/' + d.day
    case 'month':
      return d.year + '.' + d.month
    case 'year':
      return String(d.year)
    case 'decade':
      return decadeOf(d.year) + 's'
    case 'century':
      return centuryOf(d.year) + 'C'
  }
}

/** その1ステップを一意に表す表記。「2025年4月」など。 */
export function fullLabel(origin: TimeOrigin, step: number): string {
  const b = timeBadges(origin, step)
  return origin.granularity === 'year' || origin.granularity === 'decade' ? b.unit : b.upper + b.unit
}

/** 目盛りの間引き幅。 */
export function tickStride(stepCount: number, granularity: Granularity): number {
  const raw = Math.max(1, Math.round(stepCount / 10))
  const nice = granularity === 'month' ? [1, 3, 6, 12, 24, 60, 120] : [1, 2, 5, 10, 25, 50, 100, 250]
  for (const n of nice) if (raw <= n) return n
  return raw
}
