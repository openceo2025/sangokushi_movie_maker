import { useCallback, useRef } from 'react'
import { shortLabel, tickStride } from '../time'
import { durationKeysFor, speedPercentFromSeconds } from '../duration'
import type { Project } from '../types'

interface Props {
  project: Project
  time: number
  onSeek: (step: number) => void
  selectedCaptionId: string | null
  onSelectCaption: (id: string | null) => void
}

export default function Timeline({
  project,
  time,
  onSeek,
  selectedCaptionId,
  onSelectCaption,
}: Props) {
  const railRef = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)
  const total = project.stepCount

  const seekFromClient = useCallback(
    (clientX: number) => {
      const node = railRef.current
      if (!node) return
      const r = node.getBoundingClientRect()
      const u = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
      onSeek(Math.min(total - 1, Math.floor(u * total)))
    },
    [onSeek, total],
  )

  const stride = tickStride(total, project.granularity)
  const ticks: number[] = []
  for (let i = 0; i < total; i += stride) ticks.push(i)

  const pctOf = (step: number) => Math.max(0, Math.min(100, step / total * 100))
  const spanStyle = (start: number, end: number) => ({
    left: (start / total) * 100 + '%',
    width: ((end - start) / total) * 100 + '%',
  })
  const playheadLeft = (Math.min(time, total - 0.001) / total) * 100 + '%'
  const durationKeys = durationKeysFor(project)

  return (
    <div className="timeline">
      <div
        className="seek"
        ref={railRef} role="slider" tabIndex={0} aria-label="編集位置" aria-valuemin={1} aria-valuemax={total}
        aria-valuenow={Math.floor(time)+1} aria-valuetext={shortLabel(project,time)}
        onKeyDown={e=>{
          let t: number
          switch(e.key){case 'ArrowRight':case 'ArrowUp':t=Math.floor(time)+1;break;case 'ArrowLeft':case 'ArrowDown':t=Math.floor(time)-1;break;case 'Home':t=0;break;case 'End':t=total-1;break;default:return}
          e.preventDefault();e.stopPropagation();onSeek(Math.max(0,Math.min(t,total-1)))
        }}
        onPointerDown={(e) => {
          dragging.current = true
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          seekFromClient(e.clientX)
        }}
        onPointerMove={(e) => dragging.current && seekFromClient(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <div className="rail" />
        <div className="fill" style={{ width: pctOf(time) + '%' }} />
        <div className="head" style={{ left: pctOf(time) + '%' }} />
        {ticks.map((t) => {
          const at = pctOf(t)
          const shift = at < 6 ? '0' : at > 94 ? '-100%' : '-50%'
          const mark = at < 6 ? '3px' : at > 94 ? 'calc(100% - 3px)' : '50%'
          return (
            <div key={t} className="tick" style={{ left: at + '%', transform: `translateX(${shift})` }}>
              <i style={{ left: mark }} />
              {shortLabel(project, t)}
            </div>
          )
        })}
      </div>

      <div className="lanes">
        <div className="lane" data-track="時代">
          <div className="track">
            {project.eras.map((era) => (
              <button
                key={era.id}
                className="clip era"
                style={spanStyle(era.start, era.end)}
                onClick={() => onSeek(era.start)}
                title={era.name || '（時代名なし）'}
              >
                {era.name || '時代名なし'}
              </button>
            ))}
            <div className="playhead" style={{ left: playheadLeft }} />
          </div>
        </div>
        <div className="lane" data-track="字幕">
          <div className="track">
            {project.captions.map((cap) => (
              <button
                key={cap.id}
                className={'clip caption' + (cap.id === selectedCaptionId ? ' selected' : '')}
                style={spanStyle(cap.start, cap.end)}
                onClick={() => {
                  onSelectCaption(cap.id)
                  onSeek(cap.start)
                }}
                title={cap.text}
              >
                {cap.text || '（空）'}
              </button>
            ))}
            <div className="playhead" style={{ left: playheadLeft }} />
          </div>
        </div>
        <div className="lane" data-track="速度">
          <div className="track">
            {durationKeys.map((key, i) => {
              const end = durationKeys[i + 1]?.t ?? total
              return (
                <button
                  key={key.t}
                  className="clip duration"
                  style={spanStyle(key.t, end)}
                  onClick={() => onSeek(key.t)}
                  title={`${speedPercentFromSeconds(key.seconds)}%（${key.seconds.toFixed(2)}秒 / 1ステップ）`}
                >
                  {speedPercentFromSeconds(key.seconds)}%
                </button>
              )
            })}
            <div className="playhead" style={{ left: playheadLeft }} />
          </div>
        </div>
      </div>

      <p className="timeline-note">シークで編集位置を決めます。クリップを押すとその先頭へ。</p>

    </div>
  )
}
