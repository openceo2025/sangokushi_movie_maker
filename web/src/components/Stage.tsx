import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react'
import { CONTINENT, ISLANDS, polygonPath } from '../geo/continent'
import type { Scene } from '../render/scene'
import { EVENT_SPECS, RELATION_SPECS, STAGE_H, STAGE_W, type Vec } from '../types'

export type Selection =
  | { type: 'warlord'; id: string }
  | { type: 'event'; id: string }
  | { type: 'country'; id: string }
  | null

interface Props {
  scene: Scene
  interactive?: boolean
  selection?: Selection
  rootRef?: (el: HTMLDivElement | null) => void
  onSelect?: (sel: Selection) => void
  onMove?: (target: { type: 'warlord' | 'event'; id: string }, pos: Vec, commit: boolean) => void
  children?: ReactNode
}

function darken(hex: string, amount = 0.35): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const r = Math.round(((n >> 16) & 255) * (1 - amount))
  const g = Math.round(((n >> 8) & 255) * (1 - amount))
  const b = Math.round((n & 255) * (1 - amount))
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}

function shortenLine(a: Vec, b: Vec, padA: number, padB: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  return {
    from: { x: a.x + ux * padA, y: a.y + uy * padA },
    to: { x: b.x - ux * padB, y: b.y - uy * padB },
    ux,
    uy,
  }
}

function arrowPoints(tip: Vec, ux: number, uy: number, size = 2.6): string {
  const bx = tip.x - ux * size
  const by = tip.y - uy * size
  const nx = -uy
  const ny = ux
  const w = size * 0.55
  return [
    tip.x + ',' + tip.y,
    bx + nx * w + ',' + (by + ny * w),
    bx - nx * w + ',' + (by - ny * w),
  ].join(' ')
}

export default function Stage({
  scene,
  interactive = false,
  selection = null,
  rootRef,
  onSelect,
  onMove,
  children,
}: Props) {
  const atlasId = useId().replace(/:/g, '')
  const el = useRef<HTMLDivElement | null>(null)
  const drag = useRef<{ type: 'warlord' | 'event'; id: string; pointerId: number; moved: boolean } | null>(
    null,
  )

  const setRoot = useCallback(
    (node: HTMLDivElement | null) => {
      el.current = node
      rootRef?.(node)
    },
    [rootRef],
  )

  // ステージ幅から1単位のピクセル数を決めて、中身をまるごと相似形で拡縮する。
  useEffect(() => {
    const node = el.current
    if (!node) return
    const apply = () => node.style.setProperty('--u', node.clientWidth / STAGE_W + 'px')
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const toStage = useCallback((clientX: number, clientY: number): Vec => {
    const node = el.current
    if (!node) return { x: 80, y: 45 }
    const r = node.getBoundingClientRect()
    return {
      x: ((clientX - r.left) / r.width) * STAGE_W,
      y: ((clientY - r.top) / r.height) * STAGE_H,
    }
  }, [])

  const startDrag = (
    e: React.PointerEvent,
    target: { type: 'warlord' | 'event'; id: string },
  ) => {
    if (!interactive) return
    e.stopPropagation()
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { ...target, pointerId: e.pointerId, moved: false }
    onSelect?.(target)
  }

  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    d.moved = true
    onMove?.({ type: d.type, id: d.id }, toStage(e.clientX, e.clientY), false)
  }

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    if (d.moved) onMove?.({ type: d.type, id: d.id }, toStage(e.clientX, e.clientY), true)
    drag.current = null
  }

  const pct = (v: Vec) => ({ left: (v.x / STAGE_W) * 100 + '%', top: (v.y / STAGE_H) * 100 + '%' })

  return (
    <div
      className="stage"
      ref={setRoot}
      onPointerDown={() => interactive && onSelect?.(null)}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={atlasId+'sea'} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#dde7e0" />
            <stop offset="100%" stopColor="#b2cac6" />
          </linearGradient>
          <pattern id={atlasId+'grid'} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M8 0H0V8" fill="none" stroke="#55766b" strokeWidth=".16" opacity=".22"/></pattern>
        </defs>
        <rect x="0" y="0" width={STAGE_W} height={STAGE_H} fill={'url(#'+atlasId+'sea)'} />
        <rect width={STAGE_W} height={STAGE_H} fill={'url(#'+atlasId+'grid)'}/>
        <path d={polygonPath(CONTINENT)} fill="none" stroke="#7d9e93" strokeWidth="2" opacity=".34"/>
        {ISLANDS.map((poly, i) => (
          <path key={'is' + i} d={polygonPath(poly)} fill="#e6e2d9" stroke="#a8b6c3" strokeWidth={0.2} />
        ))}
        <path d={polygonPath(CONTINENT)} fill="#eeeae1" stroke="#93a4b3" strokeWidth={0.45} />

        {scene.countries.map((c) => {
          if (c.cell.length < 3) return null
          const unclaimed = c.name.trim() === ''
          return (
            <path
              key={c.id}
              d={polygonPath(c.cell)}
              fill={unclaimed ? '#ded9cd' : c.color}
              fillOpacity={unclaimed ? 0.9 : 0.34 * Math.max(0.35, c.existence)}
              stroke={unclaimed ? '#b6ae9c' : darken(c.color, 0.15)}
              strokeOpacity={0.85 * c.existence}
              strokeWidth={0.42}
              strokeLinejoin="round"
              onPointerDown={
                interactive
                  ? (e) => {
                      e.stopPropagation()
                      onSelect?.({ type: 'country', id: c.id })
                    }
                  : undefined
              }
              style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? 'pointer' : 'default' }}
            />
          )
        })}

      </svg>

      <div className="layer">
        {scene.countries.map((c) => {
          if (c.cell.length < 3 || c.area < 40) return null
          if (c.name.trim() === '' && !c.icon) return null
          // 領土の広さと横幅の両方で抑える。名前が長い国が隣と重ならないように。
          const xs = c.cell.map((p) => p.x)
          const ys = c.cell.map((p) => p.y)
          const width = Math.max(...xs) - Math.min(...xs)
          const height = Math.max(...ys) - Math.min(...ys)
          const byArea = Math.sqrt(c.area) * 0.22
          const byWidth = (width * 0.66) / Math.max(1, c.name.trim().length)
          const size = Math.max(2.4, Math.min(5, byArea, byWidth))
          // 地図の慣習に合わせて、重心よりすこし上に置く。人物と重なりにくくもなる。
          const anchor = { x: c.centroid.x, y: c.centroid.y - height * 0.17 }
          return (
            <div
              key={c.id}
              className="country-label"
              style={{
                ...pct(anchor),
                color: darken(c.color, 0.45),
                opacity: 0.76 * c.existence,
                fontSize: `calc(var(--u) * ${size.toFixed(2)})`,
              }}
            >
              {c.icon && (
                <img
                  className="country-emblem"
                  src={c.icon}
                  alt=""
                  draggable={false}
                  style={{
                    width: `calc(var(--u) * ${(size * 1.7).toFixed(2)})`,
                    height: `calc(var(--u) * ${(size * 1.7).toFixed(2)})`,
                  }}
                />
              )}
              {c.name}
            </div>
          )
        })}

        {scene.events.map((e) => {
          const spec = EVENT_SPECS[e.kind]
          const sel = selection?.type === 'event' && selection.id === e.id
          return (
            <div
              key={e.id}
              className={'chip event-chip' + (sel ? ' selected' : '')}
              style={{ ...pct(e.pos), opacity: e.opacity, cursor: interactive ? 'grab' : 'default' }}
              onPointerDown={(ev) => startDrag(ev, { type: 'event', id: e.id })}
            >
              <div
                className="glyph"
                style={{
                  width: `calc(var(--u) * ${(7 * e.size).toFixed(2)})`,
                  height: `calc(var(--u) * ${(7 * e.size).toFixed(2)})`,
                  fontSize: `calc(var(--u) * ${(3.8 * e.size).toFixed(2)})`,
                  border: `calc(var(--u) * 0.5) solid ${spec.color}`,
                  color: spec.color,
                }}
              >
                {spec.icon}
              </div>
              {e.label && <div className="name">{e.label}</div>}
            </div>
          )
        })}

        {scene.warlords.map((w) => {
          const sel = selection?.type === 'warlord' && selection.id === w.id
          const d = 11 * w.size
          return (
            <div
              key={w.id}
              className={'chip warlord-chip' + (sel ? ' selected' : '')}
              style={{ ...pct(w.pos), opacity: w.opacity, cursor: interactive ? 'grab' : 'default' }}
              onPointerDown={(ev) => startDrag(ev, { type: 'warlord', id: w.id })}
            >
              <div
                className="avatar"
                style={{
                  width: `calc(var(--u) * ${d.toFixed(2)})`,
                  height: `calc(var(--u) * ${d.toFixed(2)})`,
                  fontSize: `calc(var(--u) * ${(d * 0.42).toFixed(2)})`,
                  borderWidth: 'calc(var(--u) * 0.5)',
                }}
              >
                {w.icon ? <img src={w.icon} alt="" draggable={false} /> : (w.name || '？').slice(0, 1)}
              </div>
              {w.name && <div className="name">{w.name}</div>}
              {w.detail && <div className="detail">{w.detail}</div>}
            </div>
          )
        })}

        <div className="badge left">{scene.upper}</div>
        {scene.unit && <div className="badge right">{scene.unit}</div>}
        {scene.era && <div className="era-title">{scene.era}</div>}
        {scene.caption && <div className="caption-band">{scene.caption}</div>}
      </div>

      {/* 関係線は背景SVGから分離し、武将・イベントより上のレイヤーに置く。 */}
      <svg
        className="relation-overlay"
        viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {scene.relations.map((r) => {
          const spec = RELATION_SPECS[r.kind]
          const { from, to, ux, uy } = shortenLine(r.from, r.to, 7.5, 7.5)
          if (Math.hypot(to.x - from.x, to.y - from.y) < 3) return null
          return (
            <g key={r.id} opacity={r.opacity}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={spec.color}
                strokeWidth={1.15}
                strokeLinecap="round"
                strokeDasharray={r.kind === 'severed' ? '2 1.6' : undefined}
              />
              <polygon points={arrowPoints(to, ux, uy)} fill={spec.color} />
              {!spec.directed && <polygon points={arrowPoints(from, -ux, -uy)} fill={spec.color} />}
            </g>
          )
        })}
      </svg>

      <div className="relation-icons">
        {scene.relations.map((r) => {
          const spec = RELATION_SPECS[r.kind]
          const hostile = r.kind === 'hostile'
          return (
            <div key={r.id} className="relation-icon" style={{ ...pct(r.mid), opacity: r.opacity }}>
              <div
                className="puck"
                style={{
                  width: 'calc(var(--u) * 5)',
                  height: 'calc(var(--u) * 5)',
                  fontSize: 'calc(var(--u) * 2.8)',
                  color: hostile ? '#fff' : spec.color,
                  background: hostile ? spec.color : '#fff',
                  border: `calc(var(--u) * 0.4) solid ${spec.color}`,
                }}
              >
                {spec.icon}
              </div>
              <div className="label" style={{ background: spec.color }}>
                {spec.label}
              </div>
            </div>
          )
        })}
      </div>

      {children}
    </div>
  )
}
