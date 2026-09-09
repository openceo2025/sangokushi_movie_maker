import { useCallback, useEffect, useRef, useState } from 'react'
import { saveProject } from '../project'
import type { Project } from '../types'

export type HistoryMode = 'push' | 'replace' | 'none'

export interface ProjectStore {
  project: Project
  update: (fn: (p: Project) => Project, mode?: HistoryMode) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  dirty: boolean
}

const LIMIT = 60

/**
 * 編集中のデータは端末のブラウザストレージに置く。
 * ドラッグ中は履歴を積まない（replace）ので、取り消しが1回で効く。
 */
export function useProjectStore(initial: Project, persist = true): ProjectStore {
  const [project, setProject] = useState<Project>(initial)
  const past = useRef<Project[]>([])
  const future = useRef<Project[]>([])
  const [version, setVersion] = useState(0)
  const [dirty, setDirty] = useState(false)
  const saveTimer = useRef<number | null>(null)

  useEffect(() => {
    setProject(initial)
    past.current = []
    future.current = []
    setVersion((v) => v + 1)
  }, [initial])

  const lastMode = useRef<{ mode: HistoryMode; at: number }>({ mode: 'push', at: 0 })

  const update = useCallback(
    (fn: (p: Project) => Project, mode: HistoryMode = 'push') => {
      // 連続した文字入力は 1 回の取り消しでまとめて戻せるようにする。
      const now = Date.now()
      const grouped =
        mode === 'replace' && lastMode.current.mode === 'replace' && now - lastMode.current.at < 900
      const keep = mode === 'none' || grouped
      lastMode.current = { mode, at: now }
      setProject((prev) => {
        const next = fn(prev)
        if (next === prev) return prev
        if (!keep) {
          past.current = [...past.current.slice(-LIMIT), prev]
          future.current = []
        }
        setDirty(true)
        return next
      })
      setVersion((v) => v + 1)
    },
    [],
  )

  const undo = useCallback(() => {
    setProject((prev) => {
      const last = past.current.pop()
      if (!last) return prev
      future.current = [prev, ...future.current.slice(0, LIMIT)]
      setDirty(true)
      return last
    })
    setVersion((v) => v + 1)
  }, [])

  const redo = useCallback(() => {
    setProject((prev) => {
      const next = future.current.shift()
      if (!next) return prev
      past.current = [...past.current.slice(-LIMIT), prev]
      setDirty(true)
      return next
    })
    setVersion((v) => v + 1)
  }, [])

  useEffect(() => {
    if (!persist || !dirty) return
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      saveProject(project)
      setDirty(false)
    }, 500)
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [project, persist, dirty])

  // version は「履歴が変わった」ことを画面に伝えるためだけの数。
  const revision = version
  return {
    project,
    update,
    undo,
    redo,
    canUndo: revision >= 0 && past.current.length > 0,
    canRedo: revision >= 0 && future.current.length > 0,
    dirty,
  }
}
