import { useCallback, useEffect, useRef, useState } from 'react'
import { saveProject } from '../project'
import type { Project } from '../types'

export type HistoryMode = 'push' | 'replace' | 'none'
const LIMIT = 60

/** Editor is keyed by project id. Perform edit functions only from actions, never
 * inside React's state updaters (StrictMode may invoke those more than once). */
export function useProjectStore(initial: Project, persist = true) {
  const current = useRef(initial)
  const [project, render] = useState(initial)
  const past = useRef<Project[]>([])
  const future = useRef<Project[]>([])
  const last = useRef({ mode: 'push' as HistoryMode, at: 0 })
  const timer = useRef<number | null>(null)
  const pending = useRef(false)
  const [saveState, setSaveState] = useState<'saved' | 'pending' | 'error'>('saved')
  const flush = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (!pending.current || !persist) return true
    const ok = saveProject(current.current)
    pending.current = !ok
    setSaveState(ok ? 'saved' : 'error')
    return ok
  }, [persist])
  const put = useCallback((next: Project) => {
    current.current = next
    render(next)
    if (!persist) return
    pending.current = true
    setSaveState('pending')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }, [flush, persist])
  const update = useCallback((fn: (p: Project) => Project, mode: HistoryMode = 'push') => {
    const prev = current.current
    const next = fn(prev)
    if (next === prev) return
    const now = Date.now()
    const grouped = mode === 'replace' && last.current.mode === 'replace' && now - last.current.at < 900
    if (mode !== 'none' && !grouped) past.current = [...past.current.slice(1-LIMIT), prev]
    future.current = []
    last.current = { mode, at: now }
    put(next)
  }, [put])
  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.unshift(current.current)
    last.current = { mode: 'push', at: 0 }
    put(prev)
  }, [put])
  const redo = useCallback(() => {
    const next = future.current.shift()
    if (!next) return
    past.current.push(current.current)
    last.current = { mode: 'push', at: 0 }
    put(next)
  }, [put])
  useEffect(() => {
    // Let the browser warn before discarding work only when an actual write fails.
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current && !flush()) { e.preventDefault(); e.returnValue = '' }
    }
    window.addEventListener('beforeunload', beforeUnload)
    const hidden = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', hidden)
      flush()
    }
  }, [flush])
  return { project, update, undo, redo, flush, canUndo: past.current.length > 0, canRedo: future.current.length > 0, saveState }
}
