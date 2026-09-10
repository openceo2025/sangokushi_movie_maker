import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildScene } from '../render/scene'
import { durationAt } from '../duration'
import { fullLabel } from '../time'
import { STAGE_H, STAGE_W, type Project } from '../types'
import Stage from './Stage'

interface Props {
  project: Project
  startAt?: number
  onClose?: () => void
  onRemix?: () => void
  remixLabel?: string
}

/**
 * 再生は常に横長。端末が縦のときは画面を回して最大化する（端末の回転は求めない）。
 */
export default function Player({ project, startAt = 0, onClose, onRemix, remixLabel }: Props) {
  const [time, setTime] = useState(startAt)
  const [playing, setPlaying] = useState(true)
  const [showControls, setShowControls] = useState(true)
  const [box, setBox] = useState({ w: 0, h: 0, rotate: false })
  const hideTimer = useRef<number | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)

  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const rotate = vh > vw
      const availW = rotate ? vh : vw
      const availH = rotate ? vw : vh
      const w = Math.min(availW, (availH * STAGE_W) / STAGE_H)
      setBox({ w, h: (w * STAGE_H) / STAGE_W, rotate })
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
    }
  }, [])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setTime((t) => {
        const next = t + dt / Math.max(0.05, durationAt(project, t))
        if (next >= project.stepCount - 0.001) {
          setPlaying(false)
          return project.stepCount - 0.001
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, project, project.stepCount])

  const poke = useCallback(() => {
    setShowControls(true)
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setShowControls(false), 2600)
  }, [])

  useEffect(() => {
    poke()
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    }
  }, [poke])

  const scene = useMemo(() => buildScene(project, time), [project, time])

  const seekFromClient = (clientX: number, clientY: number) => {
    const node = barRef.current
    if (!node) return
    const r = node.getBoundingClientRect()
    // 回転していると、バーの「長さ方向」は画面の縦になる。
    const u = box.rotate
      ? (clientY - r.top) / r.height
      : (clientX - r.left) / r.width
    const v = Math.max(0, Math.min(1, u))
    setTime(v * (project.stepCount - 0.001))
  }

  return (
    <div className="player" onPointerMove={poke} onPointerDown={poke}>
      <div
        className="frame"
        style={{
          width: box.w,
          height: box.h,
          transform: 'translate(-50%, -50%)' + (box.rotate ? ' rotate(90deg)' : ''),
        }}
      >
        <Stage scene={scene} />

        {onClose && (
          <button
            className="fab"
            style={{ position: 'absolute', top: 10, left: 10, zIndex: 40, opacity: showControls ? 1 : 0, transition: 'opacity .25s' }}
            onClick={onClose}
            aria-label="閉じる"
          >
            ✕
          </button>
        )}

        {onRemix && (
          <div className="player-cta" style={{ opacity: showControls ? 1 : 0, transition: 'opacity .25s' }}>
            <button className="btn primary sm" onClick={onRemix}>
              {remixLabel ?? 'これをもとに自分で作る'}
            </button>
          </div>
        )}

        <div className={'player-controls' + (showControls ? '' : ' hidden')}>
          <button
            className="icon-btn play"
            onClick={() => {
              if (time >= project.stepCount - 0.01) setTime(0)
              setPlaying((p) => !p)
            }}
          >
            {playing ? '❚❚' : '▶'}
          </button>
          <div
            className="bar"
            ref={barRef}
            onPointerDown={(e) => {
              dragging.current = true
              ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
              seekFromClient(e.clientX, e.clientY)
            }}
            onPointerMove={(e) => dragging.current && seekFromClient(e.clientX, e.clientY)}
            onPointerUp={() => (dragging.current = false)}
          >
            <div className="rail" />
            <div className="fill" style={{ width: (time / (project.stepCount - 1)) * 100 + '%' }} />
            <div className="head" style={{ left: (time / (project.stepCount - 1)) * 100 + '%' }} />
          </div>
          <div style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, whiteSpace: 'nowrap' }}>
            {fullLabel(project, time)}
          </div>
        </div>
      </div>
    </div>
  )
}
