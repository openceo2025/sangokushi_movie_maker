import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { screeningClock } from '../screening'
import type { Project } from '../types'

export default function useScreening(project: Project, startAt = 0, autoplay = false) {
  const clock = useMemo(() => screeningClock(project), [project])
  const [time, setTime] = useState(() => Math.max(0, Math.min(project.stepCount, startAt)))
  const [playing, setPlaying] = useState(autoplay)
  const timeRef = useRef(time)
  const move = useCallback((step: number) => {
    const t = Math.max(0, Math.min(project.stepCount, step))
    timeRef.current = t
    setTime(t)
  }, [project.stepCount])
  const seek = useCallback((step: number) => {
    setPlaying(false)
    move(step)
  }, [move])
  const toggle = useCallback(() => {
    if (!playing && timeRef.current >= project.stepCount) move(0)
    setPlaying(p => !p)
  }, [playing, project.stepCount, move])
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const start = performance.now()
    const origin = clock.elapsed(timeRef.current)
    const tick = (now: number) => {
      const seconds = origin + (now - start) / 1000
      move(clock.position(seconds))
      if (seconds >= clock.total) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, clock, move])
  return { time, frameTime: Math.min(time, project.stepCount - .000001), playing, setPlaying, seek, toggle, clock }
}
