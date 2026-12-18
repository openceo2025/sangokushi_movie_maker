import { durationKeysFor } from './duration'
import type { Project } from './types'

/** The last step occupies its entire duration. Both the editor and the player use this clock.
 * The UI displays a frame just before the exclusive end, not an extra calendar step. */
export function screeningClock(project: Project) {
  let total = 0
  const keys = durationKeysFor(project)
  const spans = keys.map((key, i) => {
    const end = keys[i + 1]?.t ?? project.stepCount
    const from = total
    total += (end - key.t) * key.seconds
    return { t: key.t, seconds: key.seconds, from, until: total, end }
  })
  function elapsed(step: number): number {
    if (step >= project.stepCount) return total
    const s = spans.find(v => step < v.end) ?? spans[spans.length - 1]
    return s.from + (Math.max(0, step) - s.t) * s.seconds
  }
  function position(seconds: number): number {
    if (seconds >= total) return project.stepCount
    const s = spans.find(v => seconds < v.until) ?? spans[spans.length - 1]
    return s.t + (Math.max(0, seconds) - s.from) / s.seconds
  }
  return { total, elapsed, position }
}

export function clockLabel(seconds: number) {
  const s = Math.max(0, Math.floor(seconds + 0.000001))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
