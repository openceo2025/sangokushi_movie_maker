import { useMemo, useRef, useState } from 'react'
import {
  addRelation,
  addWarlord,
  countryHasKeyAt,
  hasKeyAt,
  placeAt,
  removeCountryKey,
  removeKeyAt,
  removeRelation,
  removeWarlord,
  setSizeAt,
  updateRelation,
  updateWarlord,
  upsertCountryKey,
} from '../edit'
import { acknowledgeRights, fileToIcon, hasAcknowledgedRights } from '../lib/image'
import type { HistoryMode } from '../lib/store'
import { buildCountryStates, placementAt, sortKeys, stepKey } from '../render/scene'
import { fullLabel } from '../time'
import {
  addCaptionAt,
  cutAt,
  deleteEraAt,
  deleteSparseAt,
  segmentAt,
  setEnd,
  setStart,
} from '../tracks'
import {
  COUNTRY_PALETTE,
  RELATION_ORDER,
  RELATION_SPECS,
  type Project,
  type RelationKind,
} from '../types'
import type { Selection } from './Stage'

export interface PanelProps {
  project: Project
  time: number
  update: (fn: (p: Project) => Project, mode?: HistoryMode) => void
  selection: Selection
  setSelection: (s: Selection) => void
  onSeek: (t: number) => void
  selectedCaptionId: string | null
  setSelectedCaptionId: (id: string | null) => void
  beginPlaceDrag: (warlordId: string, e: React.PointerEvent) => void
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <div className="hint">
      <span aria-hidden>💡</span>
      <span>{children}</span>
    </div>
  )
}

function IconField({
  value,
  onChange,
  label = 'アイコン',
}: {
  value: string | null
  onChange: (v: string | null) => void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [askRights, setAskRights] = useState(false)

  const openPicker = () => {
    if (!hasAcknowledgedRights()) {
      setAskRights(true)
      return
    }
    inputRef.current?.click()
  }

  return (
    <>
      <div className="row" style={{ gap: 12 }}>
        <div className="pick" style={{ width: 72, padding: 6 }}>
          <div className="thumb">{value ? <img src={value} alt="" /> : '＋'}</div>
        </div>
        <div style={{ flex: 1 }}>
          <div className="row wrap">
            <button className="btn sm" onClick={openPicker}>
              {value ? label + 'を変更' : label + 'を追加'}
            </button>
            {value && (
              <button className="btn sm ghost danger" onClick={() => onChange(null)}>
                外す
              </button>
            )}
          </div>
          <div className="faint" style={{ marginTop: 4 }}>
            正方形に切り出して表示します。権利のある画像だけを使ってください。
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            onChange(await fileToIcon(file))
          } catch (err) {
            alert(err instanceof Error ? err.message : '画像を読み込めませんでした')
          }
        }}
      />
      {askRights && (
        <div className="modal-backdrop" onClick={() => setAskRights(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>画像の権利について</h2>
            <p className="muted" style={{ fontSize: 13 }}>
              アップロードする画像は、あなたが利用する権利を持っているものに限ります。他人の写真・ロゴ・
              キャラクター画像などを権利なく使うことはできません。共有すると、その画像は共有リンクを
              知っている人が閲覧できる状態になります。
            </p>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn ghost" onClick={() => setAskRights(false)}>
                やめる
              </button>
              <div className="spacer" />
              <button
                className="btn primary"
                onClick={() => {
                  acknowledgeRights()
                  setAskRights(false)
                  setTimeout(() => inputRef.current?.click(), 0)
                }}
              >
                権利を持っています
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// --- 時代・字幕 -------------------------------------------------------------

export function EraPanel(props: PanelProps) {
  const { project, time, update, selectedCaptionId, setSelectedCaptionId, onSeek } = props
  const step = Math.floor(time)
  const era = segmentAt(project.eras, step)
  const capHere = segmentAt(project.captions, step)
  const capSelected =
    capHere ?? project.captions.find((c) => c.id === selectedCaptionId) ?? null

  const spanText = (s: { start: number; end: number }) =>
    fullLabel(project, s.start) + ' 〜 ' + fullLabel(project, s.end - 1)

  return (
    <div>
      <Hint>
        変更はいつも「いまの再生位置」に入ります。カットで前後に分け、削除はクリップまるごとです。
      </Hint>

      <div className="section-title">時代（画面の上に出る帯）</div>
      <div className="card">
        <div className="faint" style={{ marginBottom: 8 }}>
          {era ? spanText(era) : '—'}
        </div>
        <input
          value={era?.name ?? ''}
          placeholder="例：群雄再編期 / 第2次拡大期"
          onChange={(e) => {
            const name = e.target.value
            update(
              (p) => ({
                ...p,
                eras: p.eras.map((x) => (x.id === era?.id ? { ...x, name } : x)),
              }),
              'replace',
            )
          }}
        />
        <div className="row wrap" style={{ marginTop: 10 }}>
          <button
            className="btn sm"
            disabled={!era || step <= era.start}
            onClick={() => update((p) => ({ ...p, eras: cutAt(p.eras, step) }))}
          >
            ここでカット
          </button>
          <button
            className="btn sm danger"
            disabled={project.eras.length <= 1}
            onClick={() => update((p) => ({ ...p, eras: deleteEraAt(p.eras, step) }))}
          >
            この時代を削除
          </button>
        </div>
        <div className="faint" style={{ marginTop: 6 }}>
          時代は常に全区間を覆います。削除すると前の時代がそこまで伸びます。
        </div>
      </div>

      <div className="section-title">字幕（画面の下に出る解説）</div>
      <div className="card">
        {capSelected ? (
          <>
            <div className="faint" style={{ marginBottom: 8 }}>
              {spanText(capSelected)}
              {!capHere && '（再生位置の外）'}
            </div>
            <textarea
              value={capSelected.text}
              placeholder="例：新興勢力が北部市場を制圧。上位2社の連携が崩れる。"
              onChange={(e) => {
                const text = e.target.value
                update(
                  (p) => ({
                    ...p,
                    captions: p.captions.map((x) =>
                      x.id === capSelected.id ? { ...x, text } : x,
                    ),
                  }),
                  'replace',
                )
              }}
            />
            <div className="row wrap" style={{ marginTop: 10 }}>
              <button
                className="btn sm"
                disabled={!capHere || step <= capSelected.start}
                onClick={() => update((p) => ({ ...p, captions: cutAt(p.captions, step) }))}
              >
                ここでカット
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  update((p) => ({ ...p, captions: setStart(p.captions, capSelected.id, step) }))
                }
              >
                始まりをここに
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  update((p) => ({
                    ...p,
                    captions: setEnd(p.captions, capSelected.id, step, p.stepCount),
                  }))
                }
              >
                終わりをここに
              </button>
              <button
                className="btn sm danger"
                onClick={() => {
                  setSelectedCaptionId(null)
                  update((p) => ({
                    ...p,
                    captions: p.captions.filter((x) => x.id !== capSelected.id),
                  }))
                }}
              >
                削除
              </button>
            </div>
          </>
        ) : (
          <div className="faint">この位置には字幕がありません。</div>
        )}
        {!capHere && (
          <button
            className="btn sm block primary"
            style={{ marginTop: 10 }}
            onClick={() =>
              update((p) => {
                const next = addCaptionAt(p.captions, step, p.stepCount)
                const created = segmentAt(next, step)
                if (created) setSelectedCaptionId(created.id)
                return { ...p, captions: next }
              })
            }
          >
            ここに字幕を追加
          </button>
        )}
      </div>

      {project.captions.length > 0 && (
        <>
          <div className="section-title">字幕の一覧</div>
          <div className="card">
            {project.captions.map((c) => (
              <div className="list-row" key={c.id}>
                <button
                  className="btn sm ghost"
                  style={{ flex: 1, justifyContent: 'flex-start', textAlign: 'left' }}
                  onClick={() => {
                    setSelectedCaptionId(c.id)
                    onSeek(c.start)
                  }}
                >
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c.text || '（空）'}
                  </span>
                </button>
                <span className="faint" style={{ whiteSpace: 'nowrap' }}>
                  {fullLabel(project, c.start)}
                </span>
                <button
                  className="btn sm ghost danger"
                  onClick={() =>
                    update((p) => ({ ...p, captions: deleteSparseAt(p.captions, c.start) }))
                  }
                >
                  削除
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// --- 国 ---------------------------------------------------------------------

export function CountryPanel(props: PanelProps) {
  const { project, time, update, selection, setSelection } = props
  const step = Math.floor(time)
  const states = useMemo(() => buildCountryStates(project, step), [project, step])
  const selectedId = selection?.type === 'country' ? selection.id : states[0]?.id
  const selected = states.find((c) => c.id === selectedId) ?? states[0]
  const country = project.countries.find((c) => c.id === selected?.id)
  if (!selected || !country) return null
  const key = stepKey(sortKeys(country.keys), step)
  const activeNow = key.active

  const patch = (p: Partial<typeof key>, mode: HistoryMode = 'push') =>
    update((prj) => upsertCountryKey(prj, selected.id, step, p), mode)

  return (
    <div>
      <Hint>
        国の設定は再生位置から先に効きます。何もしなければ前の状態を引き継ぎます。勢力を上げると
        その国の領土が広がり、国境は自動で引き直されます。
      </Hint>

      <div className="picker">
        {states.map((c) => {
          const on = stepKey(sortKeys(project.countries.find((x) => x.id === c.id)!.keys), step).active
          return (
            <button
              key={c.id}
              className={'pick' + (c.id === selected.id ? ' active' : '') + (on ? '' : ' off')}
              onClick={() => setSelection({ type: 'country', id: c.id })}
            >
              <div className="swatch" style={{ background: c.color }} />
              <div className="name">{c.name.trim() || '未開の地'}</div>
            </button>
          )
        })}
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <IconField
          value={key.icon ?? null}
          label="国の印"
          onChange={(icon) => patch({ icon })}
        />
        <label className="field" style={{ marginTop: 12 }}>
          <span>国の名前（空欄にすると「未開の地」になります）</span>
          <input
            value={key.name}
            placeholder="未開の地"
            onChange={(e) => patch({ name: e.target.value }, 'replace')}
          />
        </label>

        <div className="field">
          <span>色</span>
          <div className="swatch-grid">
            {COUNTRY_PALETTE.map((c) => (
              <button
                key={c}
                className={'swatch-btn' + (c === key.color ? ' active' : '')}
                style={{ background: c }}
                onClick={() => patch({ color: c })}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <span>勢力 {Math.round(key.power)}</span>
          <div className="slider-row">
            <input
              type="range"
              min={0}
              max={100}
              value={key.power}
              onChange={(e) => patch({ power: Number(e.target.value) }, 'replace')}
            />
          </div>
        </div>

        <div className="row wrap">
          <button
            className={'btn sm' + (activeNow ? ' danger' : ' primary')}
            onClick={() => patch({ active: !activeNow })}
          >
            {activeNow ? 'ここで退場させる' : 'ここで登場させる'}
          </button>
          <button
            className="btn sm ghost"
            disabled={!countryHasKeyAt(project, selected.id, step) || step === 0}
            onClick={() => update((p) => removeCountryKey(p, selected.id, step))}
          >
            この時点の指定を削除
          </button>
        </div>
        <div className="faint" style={{ marginTop: 8 }}>
          いま {activeNow ? '登場中' : '不在'} ／ 領土のひろさ {Math.round(selected.area)}
        </div>
      </div>
    </div>
  )
}

// --- 武将 -------------------------------------------------------------------

export function WarlordPanel(props: PanelProps) {
  const { project, time, update, selection, setSelection, beginPlaceDrag } = props
  const step = Math.floor(time)
  const selectedId = selection?.type === 'warlord' ? selection.id : null
  const warlord = project.warlords.find((w) => w.id === selectedId) ?? null
  const states = useMemo(() => buildCountryStates(project, step), [project, step])
  const stateMap = useMemo(() => new Map(states.map((c) => [c.id, c])), [states])
  const placed = !!warlord && warlord.keys.length > 0
  const size = placed ? placementAt(warlord!.keys, step, stateMap).size : 1

  return (
    <div>
      <Hint>
        武将カードをプレビューへドラッグすると、その再生位置に配置されます。置いたあとは
        プレビュー上で動かすたびに、その位置がその時刻の目印になり、間は自動でつながります。
      </Hint>

      <div className="picker">
        {project.warlords.map((w) => (
          <button
            key={w.id}
            className={'pick' + (w.id === selectedId ? ' active' : '')}
            onClick={() => setSelection({ type: 'warlord', id: w.id })}
            onPointerDown={(e) => beginPlaceDrag(w.id, e)}
          >
            <div className="thumb">{w.icon ? <img src={w.icon} alt="" /> : (w.name || '？').slice(0, 1)}</div>
            <div className="name">{w.name}</div>
          </button>
        ))}
        <button
          className="pick"
          onClick={() =>
            update((p) => {
              const { project: next, id } = addWarlord(p)
              setSelection({ type: 'warlord', id })
              return next
            })
          }
        >
          <div className="thumb">＋</div>
          <div className="name">武将を追加</div>
        </button>
      </div>

      {!warlord ? (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="faint">上の一覧から武将を選ぶか、追加してください。</div>
        </div>
      ) : (
        <div className="card" style={{ marginTop: 12 }}>
          <IconField
            value={warlord.icon}
            onChange={(icon) => update((p) => updateWarlord(p, warlord.id, { icon }))}
          />
          <label className="field" style={{ marginTop: 12 }}>
            <span>名前</span>
            <input
              value={warlord.name}
              onChange={(e) =>
                update((p) => updateWarlord(p, warlord.id, { name: e.target.value }), 'replace')
              }
            />
          </label>
          <label className="field">
            <span>詳細文（任意・画面に出ます）</span>
            <textarea
              value={warlord.detail}
              placeholder="例：北部で急伸した新興勢力の代表"
              onChange={(e) =>
                update((p) => updateWarlord(p, warlord.id, { detail: e.target.value }), 'replace')
              }
            />
          </label>

          <div className="section-title">配置</div>
          {placed ? (
            <>
              <div className="field">
                <span>大きさ {size.toFixed(2)}倍</span>
                <input
                  type="range"
                  min={0.6}
                  max={2}
                  step={0.05}
                  value={size}
                  onChange={(e) =>
                    update(
                      (p) =>
                        setSizeAt(p, { type: 'warlord', id: warlord.id }, step, Number(e.target.value)),
                      'replace',
                    )
                  }
                />
              </div>
              <div className="row wrap">
                <button
                  className="btn sm"
                  onClick={() =>
                    update((p) => placeAt(p, { type: 'warlord', id: warlord.id }, step, { x: 80, y: 45 }))
                  }
                >
                  中央に置き直す
                </button>
                <button
                  className="btn sm ghost"
                  disabled={!hasKeyAt(project, { type: 'warlord', id: warlord.id }, step)}
                  onClick={() =>
                    update((p) => removeKeyAt(p, { type: 'warlord', id: warlord.id }, step))
                  }
                >
                  この時点の位置を削除
                </button>
              </div>
            </>
          ) : (
            <button
              className="btn sm block primary"
              onClick={() =>
                update((p) => placeAt(p, { type: 'warlord', id: warlord.id }, step, { x: 80, y: 45 }))
              }
            >
              プレビューの中央に置く
            </button>
          )}

          <div className="section-title">登場と退場</div>
          <div className="faint" style={{ marginBottom: 8 }}>
            {fullLabel(project, warlord.start)} 〜 {fullLabel(project, Math.max(warlord.start, warlord.end - 1))}
          </div>
          <div className="row wrap">
            <button
              className="btn sm"
              onClick={() =>
                update((p) =>
                  updateWarlord(p, warlord.id, {
                    start: step,
                    end: Math.max(step + 1, warlord.end),
                  }),
                )
              }
            >
              ここで登場
            </button>
            <button
              className="btn sm"
              onClick={() =>
                update((p) =>
                  updateWarlord(p, warlord.id, { end: Math.max(warlord.start + 1, step) }),
                )
              }
            >
              ここで退場
            </button>
            <button
              className="btn sm ghost"
              onClick={() =>
                update((p) => updateWarlord(p, warlord.id, { start: 0, end: p.stepCount }))
              }
            >
              最初から最後まで
            </button>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="btn sm danger"
              onClick={() => {
                if (!confirm(warlord.name + ' を削除しますか？関係性も消えます。')) return
                setSelection(null)
                update((p) => removeWarlord(p, warlord.id))
              }}
            >
              武将を削除
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// --- 関係性 -----------------------------------------------------------------

export function RelationPanel(props: PanelProps) {
  const { project, time, update, onSeek } = props
  const step = Math.floor(time)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [kind, setKind] = useState<RelationKind>('friendly')
  const nameOf = (id: string) => project.warlords.find((w) => w.id === id)?.name ?? '(削除済み)'

  const canAdd = a && b && a !== b

  return (
    <div>
      <Hint>
        線はふたりの位置から自動で引かれます。向きのある関係は「前の人 → 後の人」です。
        既定ではどちらかが退場するまで続き、途中で終わらせたいときは再生位置で「ここで終了」します。
      </Hint>

      <div className="card">
        <div className="section-title">関係を追加</div>
        <div className="row" style={{ gap: 6 }}>
          <select value={a} onChange={(e) => setA(e.target.value)}>
            <option value="">武将を選ぶ</option>
            {project.warlords.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <span className="faint" style={{ flex: 'none' }}>
            →
          </span>
          <select value={b} onChange={(e) => setB(e.target.value)}>
            <option value="">武将を選ぶ</option>
            {project.warlords.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <label className="field" style={{ marginTop: 10 }}>
          <span>関係の種類</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as RelationKind)}>
            <optgroup label="お互い">
              {RELATION_ORDER.filter((k) => !RELATION_SPECS[k].directed).map((k) => (
                <option key={k} value={k}>
                  {RELATION_SPECS[k].icon} {RELATION_SPECS[k].label}
                </option>
              ))}
            </optgroup>
            <optgroup label="片方向">
              {RELATION_ORDER.filter((k) => RELATION_SPECS[k].directed).map((k) => (
                <option key={k} value={k}>
                  {RELATION_SPECS[k].icon} {RELATION_SPECS[k].label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <button
          className="btn sm block primary"
          disabled={!canAdd}
          onClick={() => {
            update((p) => addRelation(p, a, b, kind, step))
            setA('')
            setB('')
          }}
        >
          {fullLabel(project, step)} から始める
        </button>
        {project.warlords.length < 2 && (
          <div className="faint" style={{ marginTop: 8 }}>
            武将が2人以上いると作れます。
          </div>
        )}
      </div>

      <div className="section-title">いまある関係</div>
      {project.relations.length === 0 ? (
        <div className="card">
          <div className="faint">まだありません。</div>
        </div>
      ) : (
        <div className="card">
          {project.relations.map((r) => {
            const spec = RELATION_SPECS[r.kind]
            const live = step >= r.start && step < r.end
            return (
              <div className="list-row" key={r.id} style={{ opacity: live ? 1 : 0.55 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    <span style={{ color: spec.color }}>{spec.icon} {spec.label}</span>
                    <span className="muted" style={{ fontWeight: 400 }}>
                      {' '}
                      {nameOf(r.a)} {spec.directed ? '→' : '↔'} {nameOf(r.b)}
                    </span>
                  </div>
                  <button
                    className="faint"
                    style={{ padding: 0, textAlign: 'left' }}
                    onClick={() => onSeek(r.start)}
                  >
                    {fullLabel(project, r.start)} 〜 {fullLabel(project, Math.max(r.start, r.end - 1))}
                  </button>
                </div>
                <button
                  className="btn sm ghost"
                  disabled={step <= r.start}
                  onClick={() =>
                    update((p) => updateRelation(p, r.id, { end: Math.max(r.start + 1, step) }))
                  }
                >
                  ここで終了
                </button>
                <button className="btn sm ghost danger" onClick={() => update((p) => removeRelation(p, r.id))}>
                  削除
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
