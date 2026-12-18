import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addEvent,
  hasKeyAt,
  placeAt,
  removeEvent,
  removeKeyAt,
  setSizeAt,
  updateEvent,
} from '../edit'
import { ApiError, shareProject } from '../lib/api'
import type { Account } from '../lib/auth'
import { useProjectStore } from '../lib/store'
import { downloadProjectBackup } from '../lib/backup'
import {
  durationAt,
  durationKeyAt,
  durationLabel,
  durationKeysFor,
  normalizeDurationKeys,
  removeDurationKey,
  secondsFromSpeedPercent,
  speedPercentFromSeconds,
  upsertDurationKey,
} from '../duration'
import { buildScene, placementAt, buildCountryStates } from '../render/scene'
import { clockLabel } from '../screening'
import useScreening from './useScreening'
import { fullLabel } from '../time'
import { clampSpan, normalizeEras } from '../tracks'
import {
  EVENT_SPECS,
  STAGE_H,
  STAGE_W,
  type EventKind,
  type Granularity,
  type Project,
  type Vec,
} from '../types'

const GRANULARITY_LABEL: Record<Granularity, string> = {
  day: '日',
  month: '月',
  year: '年',
  decade: '10年',
  century: '100年',
}
import Player from './Player'
import Stage, { type Selection } from './Stage'
import Timeline from './Timeline'
import { CountryPanel, EraPanel, RelationPanel, WarlordPanel, type PanelProps } from './panels'

type Tab = 'era' | 'country' | 'warlord' | 'relation'

const TABS: { key: Tab; label: string }[] = [
  { key: 'era', label: '時代・字幕' },
  { key: 'country', label: '国' },
  { key: 'warlord', label: '武将' },
  { key: 'relation', label: '関係性' },
]

interface Props {
  project: Project
  account: Account | null
  onExit: () => void
}

export default function Editor({ project: initial, account, onExit }: Props) {
  const store = useProjectStore(initial)
  const { project, update } = store
  const { frameTime: time, time: rawTime, playing, setPlaying, seek: seekPosition, toggle, clock } = useScreening(project)
  const [tab, setTab] = useState<Tab>('era')
  const [selection, setSelection] = useState<Selection>(null)
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [eventMenu, setEventMenu] = useState(false)
  const [settings, setSettings] = useState(false)
  const [share, setShare] = useState<{ open: boolean; url?: string; error?: string; busy?: boolean }>({
    open: false,
  })
  const [toast, setToast] = useState<string | null>(null)

  const stageEl = useRef<HTMLDivElement | null>(null)
  const eventInspectorRef = useRef<HTMLDivElement | null>(null)
  const dragPushed = useRef(false)
  const step = Math.floor(time)

  const scene = useMemo(() => buildScene(project, time), [project, time])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2400)
  }, [])

  const seek = useCallback((step: number) => seekPosition(Math.max(0, Math.min(step, project.stepCount - 1))), [seekPosition, project.stepCount])
  const chapter = project.eras.findIndex(s => step >= s.start && step < s.end)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (fullscreen || settings || share.open || e.isComposing || target?.closest('input, textarea, select, button, summary, a, [role="slider"], [contenteditable="true"]')) return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'ArrowLeft') {
        seek(step - 1)
      } else if (e.key === 'ArrowRight') {
        seek(step + 1)
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seek, step, store, toggle, fullscreen, settings, share.open])

  // --- プレビュー上のドラッグ ------------------------------------------------
  const onMove = useCallback(
    (target: { type: 'warlord' | 'event'; id: string }, pos: Vec, commit: boolean) => {
      const mode = dragPushed.current ? 'none' : 'push'
      dragPushed.current = true
      update((p) => placeAt(p, target, step, pos), mode)
      if (commit) dragPushed.current = false
    },
    [step, update],
  )

  // --- 一覧からプレビューへドラッグして配置 ----------------------------------
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null)
  const pending = useRef<{ id: string; sx: number; sy: number; active: boolean } | null>(null)

  const beginPlaceDrag = useCallback(
    (warlordId: string, e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      pending.current = { id: warlordId, sx: e.clientX, sy: e.clientY, active: false }

      const move = (ev: PointerEvent) => {
        const st = pending.current
        if (!st) return
        if (!st.active && Math.hypot(ev.clientX - st.sx, ev.clientY - st.sy) > 8) st.active = true
        if (st.active) {
          ev.preventDefault()
          setGhost({ id: st.id, x: ev.clientX, y: ev.clientY })
        }
      }
      const up = (ev: PointerEvent) => {
        const st = pending.current
        pending.current = null
        setGhost(null)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        if (!st?.active) return
        const node = stageEl.current
        if (!node) return
        const r = node.getBoundingClientRect()
        if (
          ev.clientX < r.left ||
          ev.clientX > r.right ||
          ev.clientY < r.top ||
          ev.clientY > r.bottom
        ) {
          return
        }
        const pos = {
          x: ((ev.clientX - r.left) / r.width) * STAGE_W,
          y: ((ev.clientY - r.top) / r.height) * STAGE_H,
        }
        update((p) => placeAt(p, { type: 'warlord', id: st.id }, step, pos))
        setSelection({ type: 'warlord', id: st.id })
        showToast(fullLabel(project, step) + ' に配置しました')
      }
      window.addEventListener('pointermove', move, { passive: false })
      window.addEventListener('pointerup', up)
    },
    [project, step, update, showToast],
  )

  // --- イベント -------------------------------------------------------------
  const selectedEvent =
    selection?.type === 'event' ? project.events.find((e) => e.id === selection.id) ?? null : null

  // イベントのインスペクターは、外側のステージだけでなく、サイドパネルや
  // ヘッダーなど別の場所を押したときにも閉じる。
  useEffect(() => {
    if (!selectedEvent) return
    const onOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && eventInspectorRef.current?.contains(target)) return
      setSelection(null)
    }
    document.addEventListener('pointerdown', onOutsidePointerDown)
    return () => document.removeEventListener('pointerdown', onOutsidePointerDown)
  }, [selectedEvent?.id, setSelection])

  const addEventOfKind = (kind: EventKind) => {
    setEventMenu(false)
    update((p) => {
      const { project: next, id } = addEvent(p, kind, step, { x: 80, y: 46 })
      setSelection({ type: 'event', id })
      return next
    })
    showToast(EVENT_SPECS[kind].label + 'を置きました。ドラッグで動かせます')
  }

  const eventSize = useMemo(() => {
    if (!selectedEvent) return 1
    const states = buildCountryStates(project, step)
    return placementAt(selectedEvent.keys, step, new Map(states.map((c) => [c.id, c]))).size
  }, [selectedEvent, project, step])

  // --- 共有 -----------------------------------------------------------------
  const doShare = async () => {
    setShare({ open: true, busy: true })
    try {
      const res = await shareProject(project, account?.token ?? '')
      setShare({ open: true, url: res.url })
    } catch (err) {
      setShare({
        open: true,
        error:
          err instanceof ApiError
            ? err.message
            : '共有できませんでした。時間をおいて試してください。',
      })
    }
  }

  const panelProps: PanelProps = {
    project,
    time,
    update,
    selection,
    setSelection,
    onSeek: seek,
    selectedCaptionId,
    setSelectedCaptionId,
    beginPlaceDrag,
  }

  const ghostWarlord = ghost ? project.warlords.find((w) => w.id === ghost.id) : null

  return (
    <div className="shell studio-editor">
      <div className="topbar editor-top">
        <button className="icon-btn" onClick={() => { if (store.flush()) onExit(); else showToast('端末に保存できません。JSONでバックアップしてください。') }} aria-label="もどる">
          ←
        </button>
        <input
          className="title-input"
          aria-label="作品名"
          value={project.title}
          onChange={(e) => update((p) => ({ ...p, title: e.target.value }), 'replace')}
        />
        <span className={'save-status '+store.saveState} role="status" title={store.saveState==='saved'?'この端末に保存済み':undefined}>{store.saveState==='saved'?'保存済み':store.saveState==='pending'?'保存中':'保存失敗'}</span>
        <button className="icon-btn" onClick={() => { setPlaying(false);setSettings(true) }} aria-label="設定">
          ⚙
        </button>
        <button className="btn sm backup-btn" title="編集中の内容をJSONファイルに保存" aria-label="バックアップ" onClick={() => {
          try {
            downloadProjectBackup(project)
            showToast('バックアップのダウンロードを開始しました')
          } catch {
            showToast('バックアップを作成できませんでした。もう一度お試しください')
          }
        }}>
          <span className="long-label">バックアップ</span><span className="short-label">JSON</span>
        </button>
        <button className="btn sm primary" onClick={() => { setPlaying(false);setShare({open:true}) }}>
          共有
        </button>
      </div>

      <div className="workspace">
        <div className="left">
          <div className="stage-holder">
            <div className="monitor-line"><span><i/> プレビュー</span><span>場面 {chapter+1} / {project.eras.length}</span></div>
            <Stage
              scene={scene}
              interactive
              selection={selection}
              rootRef={(el) => (stageEl.current = el)}
              onSelect={(s) => {
                setSelection(s)
                if (s?.type === 'country') setTab('country')
                if (s?.type === 'warlord') setTab('warlord')
              }}
              onMove={onMove}
            >
              <div className="fab-stack">
                {eventMenu &&
                  (Object.keys(EVENT_SPECS) as EventKind[]).map((k) => (
                    <button
                      key={k}
                      className="fab"
                      title={EVENT_SPECS[k].label}
                      onClick={() => addEventOfKind(k)}
                    >
                      {EVENT_SPECS[k].icon}
                    </button>
                  ))}
                <button
                  className={'fab' + (eventMenu ? ' on' : '')}
                  onClick={() => setEventMenu((v) => !v)}
                  aria-label="出来事を置く"
                >
                  {eventMenu ? '×' : '＋'}
                </button>
              </div>

              {selectedEvent && (
                <div
                  className="inspector"
                  ref={eventInspectorRef}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="row" style={{ marginBottom: 6 }}>
                    <strong style={{ fontSize: 12 }}>
                      {EVENT_SPECS[selectedEvent.kind].icon} {EVENT_SPECS[selectedEvent.kind].label}
                    </strong>
                    <div className="spacer" />
                    <button className="btn sm ghost" onClick={() => setSelection(null)}>
                      閉じる
                    </button>
                  </div>
                  <input
                    value={selectedEvent.label}
                    placeholder="出来事の名前（例：北部での価格競争）"
                    onChange={(e) =>
                      update(
                        (p) => updateEvent(p, selectedEvent.id, { label: e.target.value }),
                        'replace',
                      )
                    }
                  />
                  <div className="row wrap" style={{ marginTop: 8 }}>
                    <input
                      type="range"
                      min={0.6}
                      max={2}
                      step={0.05}
                      value={eventSize}
                      style={{ flex: 1, minWidth: 120 }}
                      onChange={(e) =>
                        update(
                          (p) =>
                            setSizeAt(
                              p,
                              { type: 'event', id: selectedEvent.id },
                              step,
                              Number(e.target.value),
                            ),
                          'replace',
                        )
                      }
                    />
                    <button
                      className="btn sm"
                      onClick={() =>
                        update((p) =>
                          updateEvent(p, selectedEvent.id, {
                            end: Math.max(selectedEvent.start + 1, step),
                          }),
                        )
                      }
                    >
                      ここで終了
                    </button>
                    <button
                      className="btn sm ghost"
                      disabled={!hasKeyAt(project, { type: 'event', id: selectedEvent.id }, step)}
                      onClick={() =>
                        update((p) => removeKeyAt(p, { type: 'event', id: selectedEvent.id }, step))
                      }
                    >
                      位置を削除
                    </button>
                    <button
                      className="btn sm ghost danger"
                      onClick={() => {
                        setSelection(null)
                        update((p) => removeEvent(p, selectedEvent.id))
                      }}
                    >
                      削除
                    </button>
                  </div>
                  <div className="faint" style={{ marginTop: 6 }}>
                    {fullLabel(project, selectedEvent.start)} 〜{' '}
                    {fullLabel(project, Math.max(selectedEvent.start, selectedEvent.end - 1))}
                  </div>
                </div>
              )}
            </Stage>
          </div>

          <div className="transport">
            <button className="icon-btn" onClick={() => seek(step - 1)} aria-label="1つ戻る">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 3v10m9-10L6 8l6 5"/></svg>
            </button>
            <button
              className="icon-btn play"
              aria-label={playing ? "一時停止" : "再生"}
              onClick={toggle}
            >
              {playing ? '❚❚' : '▶'}
            </button>
            <button className="icon-btn" onClick={() => seek(step + 1)} aria-label="1つ進む">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M13 3v10M4 3l6 5-6 5"/></svg>
            </button>
            <div className="now"><b>{fullLabel(project, time)}</b><small>{clockLabel(clock.elapsed(rawTime))} / {clockLabel(clock.total)}</small></div>
            <div className="spacer" />
            <button
              className="icon-btn"
              onClick={store.undo}
              disabled={!store.canUndo}
              aria-label="取り消す"
            >
              ↶
            </button>
            <button
              className="icon-btn"
              onClick={store.redo}
              disabled={!store.canRedo}
              aria-label="やり直す"
            >
              ↷
            </button>
            <button className="btn sm screening-btn" onClick={() => { if (rawTime >= project.stepCount) seek(0);setPlaying(false);setFullscreen(true) }} aria-label="全画面で再生">
              上映
            </button>
          </div>

          <Timeline
            project={project}
            time={time}
            onSeek={seek}
            selectedCaptionId={selectedCaptionId}
            onSelectCaption={(id)=>{setSelectedCaptionId(id);setTab('era')}}
          />
        </div>

        <div className="right">
          <div className="tabs" aria-label="編集対象">
            {TABS.map((t) => (
              <button
                key={t.key}
                aria-pressed={tab===t.key}
                className={'tab' + (tab === t.key ? ' active' : '')}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="sheet">
            {tab === 'era' && <EraPanel {...panelProps} />}
            {tab === 'country' && <CountryPanel {...panelProps} />}
            {tab === 'warlord' && <WarlordPanel {...panelProps} />}
            {tab === 'relation' && <RelationPanel {...panelProps} />}
          </div>
        </div>
      </div>

      {ghost && ghostWarlord && (
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              overflow: 'hidden',
              border: '2px solid #fff',
              background: '#f4f2ee',
              display: 'grid',
              placeItems: 'center',
              color: '#4a5261',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(0,0,0,.4)',
            }}
          >
            {ghostWarlord.icon ? (
              <img
                src={ghostWarlord.icon}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              (ghostWarlord.name || '？').slice(0, 1)
            )}
          </div>
        </div>
      )}

      {fullscreen && (
        <Player project={project} startAt={time} onClose={() => setFullscreen(false)} />
      )}

      {settings && (
        <div className="modal-backdrop" onClick={() => setSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>この作品の設定</h2>
            <label className="field" style={{ marginTop: 14 }}>
              <span>
                この「{GRANULARITY_LABEL[project.granularity]}」の再生速度{' '}
                {speedPercentFromSeconds(durationAt(project, time))}%
              </span>
              <input
                type="range"
                min={25}
                max={400}
                step={5}
                value={speedPercentFromSeconds(durationAt(project, time))}
                onChange={(e) =>
                  update(
                    (p) => upsertDurationKey(p, step, secondsFromSpeedPercent(Number(e.target.value))),
                    'replace',
                  )
                }
              />
              <span className="faint">
                {durationLabel(durationAt(project, time))}。いまの位置にキーを打ち、次のキーまで適用します。
              </span>
            </label>
            <div className="card" style={{ marginTop: 4, marginBottom: 14 }}>
              <div className="row">
                <span className="faint">この作品の速度キー</span>
                <div className="spacer" />
                <button
                  className="btn sm ghost danger"
                  disabled={step === 0 || !durationKeyAt(project, step)}
                  onClick={() => update((p) => removeDurationKey(p, step))}
                >
                  このキーを削除
                </button>
              </div>
              <div className="faint" style={{ marginTop: 8, lineHeight: 1.7 }}>
                {durationKeysFor(project).map((key, i, keys) => {
                  const next = keys[i + 1]?.t ?? project.stepCount
                  return (
                    <div key={key.t}>
                      {fullLabel(project, key.t)} 〜 {fullLabel(project, Math.max(key.t, next - 1))}：{' '}
                      {speedPercentFromSeconds(key.seconds)}%（{durationLabel(key.seconds)}）
                    </div>
                  )
                })}
              </div>
            </div>
            <label className="field">
              <span>ステップ数（全体の長さ）</span>
              <input
                type="number"
                min={2}
                max={2000}
                value={project.stepCount}
                onChange={(e) => {
                  const n = Math.max(2, Math.min(2000, Number(e.target.value) || 2))
                  update((p) => ({
                    ...p,
                    stepCount: n,
                    eras: normalizeEras(p.eras, n),
                    captions: p.captions
                      .filter((c) => c.start < n)
                      .map((c) => ({ ...c, ...clampSpan(c, n) })),
                    warlords: p.warlords.map((w) => ({ ...w, ...clampSpan(w, n) })),
                    events: p.events.map((ev) => ({ ...ev, ...clampSpan(ev, n) })),
                    relations: p.relations.map((r) => ({ ...r, ...clampSpan(r, n) })),
                    durationKeys: normalizeDurationKeys(p, n),
                  }))
                  seekPosition(Math.min(time, n - 1))
                }}
              />
              <span className="faint">
                いまの粒度は「{GRANULARITY_LABEL[project.granularity]}」きざみです。
              </span>
            </label>
            <div className="row" style={{ marginTop: 12 }}>
              <div className="spacer" />
              <button className="btn primary" onClick={() => setSettings(false)}>
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {share.open && (
        <div className="modal-backdrop" onClick={() => setShare({ open: false })}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>再生リンクを共有</h2>
            {!share.url && !share.busy && !share.error && <p className="muted">{account?.token
              ? 'リンクを発行すると、いまの作品と画像が共有サーバーにコピーされます。リンクを知っている人が再生できます。'
              : 'ゲストではリンクを発行できません。端末への保存・再生・JSONバックアップはそのまま使えます。共有にはGoogle連携と共有サーバーが必要です。'}</p>}
            {share.busy && <p className="muted">アップロードしています…</p>}
            {share.error && <p style={{ color: '#ff8b82' }}>{share.error}</p>}
            {share.url && (
              <>
                <p className="muted" style={{ fontSize: 13 }}>
                  このリンクを開いた人は、ログインなしでそのまま再生できます。編集したくなったら、
                  その場で自分のコピーを作って続けられます。
                </p>
                <input readOnly value={share.url} onFocus={(e) => e.currentTarget.select()} />
                <div className="row" style={{ marginTop: 12 }}>
                  <button
                    className="btn primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(share.url!)
                        showToast('リンクをコピーしました')
                      } catch {
                        showToast('コピーできませんでした')
                      }
                    }}
                  >
                    リンクをコピー
                  </button>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button
                      className="btn"
                      onClick={() =>
                        navigator
                          .share({ title: project.title, url: share.url })
                          .catch(() => undefined)
                      }
                    >
                      共有する
                    </button>
                  )}
                  <div className="spacer" />
                  <button className="btn ghost" onClick={() => setShare({ open: false })}>
                    閉じる
                  </button>
                </div>
              </>
            )}
            {!share.url && !share.busy && (
              <div className="row" style={{ marginTop: 14 }}>
                <div className="spacer" />
                <button className="btn" onClick={() => setShare({ open: false })}>
                  閉じる
                </button>
                {account?.token && <button className="btn primary" onClick={doShare}>
                  {share.error ? 'もう一度' : 'リンクを発行'}
                </button>}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
