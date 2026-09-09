import type { CaptionSegment, EraSegment, Segment } from './types'

// ---------------------------------------------------------------------------
// トラック操作
//
// 動画編集ソフトと同じ考え方。
//   カット  : 再生位置で前後に割る（現在ステップは「後ろ」に属する）
//   削除    : クリップまるごと消す
//   時代    : 常に全域を覆うので、削除された区間は前のクリップが伸びて埋める
//   字幕など: 削除するとそこは空白になる
// 時間指定はすべて再生位置（シーク）経由。日付ピッカーの類は持たない。
// ---------------------------------------------------------------------------

export function uid(prefix: string): string {
  return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
}

export function sortSegments<T extends Segment>(list: T[]): T[] {
  return [...list].sort((a, b) => a.start - b.start)
}

export function segmentAt<T extends Segment>(list: T[], t: number): T | undefined {
  return list.find((s) => t >= s.start && t < s.end)
}

/** 再生位置より後ろにある最初のクリップ。 */
export function nextSegment<T extends Segment>(list: T[], t: number): T | undefined {
  return sortSegments(list).find((s) => s.start > t)
}

export function previousSegment<T extends Segment>(list: T[], t: number): T | undefined {
  return sortSegments(list)
    .filter((s) => s.end <= t)
    .pop()
}

/** カット。t が境目のときや端のときは何もしない。 */
export function cutAt<T extends Segment>(list: T[], t: number): T[] {
  const seg = segmentAt(list, t)
  if (!seg || t <= seg.start) return list
  const head = { ...seg, end: t }
  const tail = { ...seg, id: uid('seg'), start: t }
  return sortSegments(list.flatMap((s) => (s.id === seg.id ? [head, tail] : [s])))
}

/** 時代トラック用の削除。前のクリップが伸びて穴を埋める（先頭なら次が前へ伸びる）。 */
export function deleteEraAt(list: EraSegment[], t: number): EraSegment[] {
  const sorted = sortSegments(list)
  if (sorted.length <= 1) return list
  const i = sorted.findIndex((s) => t >= s.start && t < s.end)
  if (i < 0) return list
  const target = sorted[i]
  const rest = sorted.filter((s) => s.id !== target.id)
  if (i > 0) {
    const prev = rest[i - 1]
    rest[i - 1] = { ...prev, end: target.end }
  } else {
    rest[0] = { ...rest[0], start: target.start }
  }
  return rest
}

/** 字幕トラック用の削除。そこは空白になる。 */
export function deleteSparseAt<T extends Segment>(list: T[], t: number): T[] {
  const seg = segmentAt(list, t)
  if (!seg) return list
  return list.filter((s) => s.id !== seg.id)
}

/** 選択中クリップの始まりを再生位置に合わせる。隣のクリップは食わない。 */
export function setStart<T extends Segment>(list: T[], id: string, t: number): T[] {
  const seg = list.find((s) => s.id === id)
  if (!seg) return list
  const others = list.filter((s) => s.id !== id)
  const lowerBound = others.filter((s) => s.end <= seg.start).reduce((m, s) => Math.max(m, s.end), 0)
  const start = Math.max(lowerBound, Math.min(t, seg.end - 1))
  return sortSegments(list.map((s) => (s.id === id ? { ...s, start } : s)))
}

/** 選択中クリップの終わりを再生位置に合わせる（そのステップまで表示）。 */
export function setEnd<T extends Segment>(list: T[], id: string, t: number, stepCount: number): T[] {
  const seg = list.find((s) => s.id === id)
  if (!seg) return list
  const others = list.filter((s) => s.id !== id)
  const upperBound = others
    .filter((s) => s.start >= seg.end)
    .reduce((m, s) => Math.min(m, s.start), stepCount)
  const end = Math.min(upperBound, Math.max(t + 1, seg.start + 1))
  return sortSegments(list.map((s) => (s.id === id ? { ...s, end } : s)))
}

/** 再生位置に新しい字幕クリップを足す。次のクリップの手前まで伸びる。 */
export function addCaptionAt(list: CaptionSegment[], t: number, stepCount: number): CaptionSegment[] {
  if (segmentAt(list, t)) return list
  const next = nextSegment(list, t)
  const seg: CaptionSegment = {
    id: uid('cap'),
    start: t,
    end: next ? next.start : stepCount,
    text: '',
  }
  return sortSegments([...list, seg])
}

/** stepCount 変更などのあとで、時代トラックの「全域を隙間なく覆う」を回復する。 */
export function normalizeEras(list: EraSegment[], stepCount: number): EraSegment[] {
  const sorted = sortSegments(list).filter((s) => s.start < stepCount)
  if (sorted.length === 0) {
    return [{ id: uid('era'), start: 0, end: stepCount, name: '' }]
  }
  const out: EraSegment[] = []
  for (let i = 0; i < sorted.length; i++) {
    const start = i === 0 ? 0 : out[i - 1].end
    const end = i === sorted.length - 1 ? stepCount : Math.min(sorted[i + 1].start, stepCount)
    out.push({ ...sorted[i], start, end: Math.max(end, start + 1) })
  }
  return out
}

export function clampSpan(span: { start: number; end: number }, stepCount: number) {
  const start = Math.max(0, Math.min(span.start, stepCount - 1))
  const end = Math.max(start + 1, Math.min(span.end, stepCount))
  return { start, end }
}
