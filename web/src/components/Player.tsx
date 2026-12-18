import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildScene } from '../render/scene'
import { clockLabel } from '../screening'
import { fullLabel } from '../time'
import type { Project } from '../types'
import Stage from './Stage'
import useScreening from './useScreening'

interface Props { project: Project; startAt?: number; onClose?: () => void; onRemix?: () => void; remixLabel?: string }
const measure = () => {
  const w = window.innerWidth, h = window.innerHeight
  return { w: Math.max(w,h), h: Math.min(w,h), rotate: h>w }
}

/** Reserve separate rails for playback controls and subtitles. Rotated phones use the
 * same landscape coordinates, including for pointer seeking. */
export default function Player({ project, startAt = 0, onClose, onRemix, remixLabel }: Props) {
  const { time, frameTime, playing, seek, toggle, clock } = useScreening(project, startAt, true)
  const [box,setBox] = useState(measure)
  const [recent,setRecent] = useState(true)
  const timer = useRef<number | null>(null)
  const root = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)
  const poke = useCallback(() => {
    setRecent(true)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(()=>setRecent(false), 3000)
  }, [])
  useEffect(()=>{
    const resize = () => setBox(measure())
    window.addEventListener('resize',resize)
    window.addEventListener('orientationchange',resize)
    const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null
    root.current?.focus({preventScroll:true})
    poke()
    return ()=>{
      window.removeEventListener('resize',resize);window.removeEventListener('orientationchange',resize)
      if(timer.current !== null) window.clearTimeout(timer.current)
      if (previous?.isConnected) previous.focus({preventScroll:true})
    }
  },[poke])
  const scene = useMemo(()=>buildScene(project,frameTime),[project,frameTime])
  const chapter = project.eras.findIndex(s=>frameTime>=s.start && frameTime<s.end)
  const elapsed = clock.elapsed(time)
  const ended = time >= project.stepCount
  const chrome = recent || !playing
  const top = box.h < 360 ? 36 : 46, bottom = box.h < 360 ? 42 : 56
  const stageWidth = Math.min(box.w, Math.max(1,box.h - top - bottom)*16/9)
  const scrub=(e: React.PointerEvent<HTMLDivElement>)=>{
    const r=e.currentTarget.getBoundingClientRect()
    const fraction=box.rotate?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width
    seek(clock.position(Math.min(1,Math.max(0,fraction))*clock.total))
  }
  return <div ref={root} className="player screening-room" tabIndex={-1} aria-label={project.title+'の上映'}
    onPointerMove={poke} onPointerDown={poke} onFocusCapture={poke}
    onKeyDown={e=>{
      poke()
      if (e.key==='Escape' && onClose) { e.preventDefault();e.stopPropagation();onClose() }
      else if (e.key===' ' && !(e.target instanceof HTMLButtonElement)) {e.preventDefault();e.stopPropagation();toggle()}
    }}>
    <div className={'frame projection'+(chrome?' chrome-on':'')} style={{width:box.w,height:box.h,
      gridTemplateRows:top+'px 1fr '+bottom+'px',transform:'translate(-50%, -50%)'+(box.rotate?' rotate(90deg)':'')}}>
      <header className="screen-head">
        {onClose && <button className="screen-back" onClick={onClose} aria-label="閉じる">← <span>戻る</span></button>}
        <div className="screen-title"><small>上映室</small><b>{project.title || '無題'}</b></div>
        {onRemix && <button className="btn sm" onClick={onRemix}>{remixLabel ?? 'コピーして編集'}</button>}
      </header>
      <div className="screen-stage"><div style={{width:stageWidth}}><Stage scene={scene}/></div></div>
      <div className="screen-transport">
        <button className="screen-play" aria-label={ended?'最初から再生':playing?'一時停止':'再生'} onClick={toggle}>{ended?'↺':playing?'Ⅱ':'▶'}</button>
        <span className="screen-chapter">{ended?'上映終了':'場面 '+(chapter<0?'―':String(chapter+1).padStart(2,'0'))}</span>
        <div className="screen-bar" role="slider" tabIndex={0} aria-label="上映位置" aria-valuemin={0} aria-valuemax={clock.total}
          aria-valuenow={Number(elapsed.toFixed(2))} aria-valuetext={clockLabel(elapsed)+'、'+fullLabel(project,frameTime)}
          onKeyDown={e=>{
            let target:number
            switch(e.key){case 'ArrowRight':case 'ArrowUp':target=Math.floor(time)+1;break;case 'ArrowLeft':case 'ArrowDown':target=Math.ceil(time)-1;break;case 'Home':target=0;break;case 'End':target=project.stepCount;break;default:return}
            e.preventDefault();e.stopPropagation();seek(target)
          }}
          onPointerDown={e=>{dragging.current=true;e.currentTarget.setPointerCapture(e.pointerId);scrub(e)}}
          onPointerMove={e=>{if(dragging.current)scrub(e)}}
          onPointerUp={()=>dragging.current=false} onLostPointerCapture={()=>dragging.current=false} onPointerCancel={()=>dragging.current=false}>
          <div className="screen-rail"><div style={{width:Math.min(100,100*elapsed/clock.total)+'%'}}/>
            {project.eras.slice(1).map(e=><i key={e.id} style={{left:100*clock.elapsed(e.start)/clock.total+'%'}}/>)}</div>
        </div>
        <span className="screen-clock">{clockLabel(elapsed)} <em>/</em> {clockLabel(clock.total)}</span>
      </div>
    </div>
  </div>
}
