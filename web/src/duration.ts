import type { DurationKey, Project } from './types'

export const DEFAULT_STEP_SECONDS = 0.6
export const MIN_STEP_SECONDS = 0.15
export const MAX_STEP_SECONDS = 2.4

const clampSeconds = (seconds: number) =>
  Math.max(MIN_STEP_SECONDS, Math.min(MAX_STEP_SECONDS, Number.isFinite(seconds) ? seconds : DEFAULT_STEP_SECONDS))

/** 旧データも同じ形で扱うための読み取り専用のキー列。 */
export function durationKeysFor(project: Project): DurationKey[] {
  const source = Array.isArray(project.durationKeys) ? project.durationKeys : []
  const keys = source
    .filter((key) => Number.isFinite(key.t) && Number.isFinite(key.seconds))
    .map((key) => ({ t: Math.max(0, Math.floor(key.t)), seconds: clampSeconds(key.seconds) }))
    .filter((key) => key.t < project.stepCount)
    .sort((a, b) => a.t - b.t)
  if (keys.length === 0) return [{ t: 0, seconds: clampSeconds(project.stepSeconds) }]
  if (keys[0].t > 0) keys.unshift({ t: 0, seconds: clampSeconds(project.stepSeconds) })
  return keys.filter((key, i) => i === 0 || key.t !== keys[i - 1].t)
}

export function durationAt(project: Project, t: number): number {
  const keys = durationKeysFor(project)
  let current = keys[0]
  for (const key of keys) {
    if (key.t <= t) current = key
    else break
  }
  return current.seconds
}

export function durationKeyAt(project: Project, t: number): DurationKey | undefined {
  return durationKeysFor(project).find((key) => key.t === Math.floor(t))
}

export function normalizeDurationKeys(project: Project, stepCount = project.stepCount): DurationKey[] {
  const keys = durationKeysFor(project)
    .filter((key) => key.t < stepCount)
    .map((key) => ({ ...key, t: Math.max(0, Math.floor(key.t)), seconds: clampSeconds(key.seconds) }))
  if (keys.length === 0 || keys[0].t !== 0) {
    keys.unshift({ t: 0, seconds: clampSeconds(project.stepSeconds) })
  }
  return keys.filter((key, i) => i === 0 || key.t !== keys[i - 1].t)
}

export function upsertDurationKey(project: Project, t: number, seconds: number): Project {
  const step = Math.max(0, Math.min(project.stepCount - 1, Math.floor(t)))
  const keys = normalizeDurationKeys(project).filter((key) => key.t !== step)
  keys.push({ t: step, seconds: clampSeconds(seconds) })
  keys.sort((a, b) => a.t - b.t)
  return {
    ...project,
    // Keep the legacy field in sync at t=0 for old readers and old backups.
    stepSeconds: step === 0 ? clampSeconds(seconds) : project.stepSeconds,
    durationKeys: keys,
  }
}

export function removeDurationKey(project: Project, t: number): Project {
  const step = Math.floor(t)
  if (step <= 0 || !project.durationKeys?.some((key) => key.t === step)) return project
  return { ...project, durationKeys: normalizeDurationKeys(project).filter((key) => key.t !== step) }
}

/** 100% is the normal speed (DEFAULT_STEP_SECONDS). */
export function speedPercentFromSeconds(seconds: number): number {
  return Math.round((DEFAULT_STEP_SECONDS / clampSeconds(seconds)) * 100)
}

export function secondsFromSpeedPercent(percent: number): number {
  const speed = Math.max(25, Math.min(400, Number.isFinite(percent) ? percent : 100))
  return clampSeconds(DEFAULT_STEP_SECONDS / (speed / 100))
}

export function durationLabel(seconds: number): string {
  return seconds.toFixed(2) + '秒 / ' + '1ステップ'
}
