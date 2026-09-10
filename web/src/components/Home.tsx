import { useEffect, useMemo, useRef, useState } from 'react'
import { deleteProject, duplicateProject, listProjects, makeProject, saveProject } from '../project'
import { GRANULARITIES } from '../time'
import type { Account } from '../lib/auth'
import { isAuthConfigured, renderGoogleButton, signInAsGuest, signOut } from '../lib/auth'
import { MAX_COUNTRIES } from '../geo/continent'
import { downloadProjectBackup, readProjectBackup } from '../lib/backup'
import type { Granularity, Project } from '../types'

interface Props {
  account: Account | null
  setAccount: (a: Account | null) => void
  onOpen: (id: string) => void
  onPlay: (id: string) => void
  onCreate: (p: Project) => void
}

export function SignInCard({
  setAccount,
  note,
}: {
  setAccount: (a: Account | null) => void
  note?: string
}) {
  const holder = useRef<HTMLDivElement | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isAuthConfigured() || !holder.current) return
    renderGoogleButton(holder.current, setAccount).catch((e) =>
      setError(e instanceof Error ? e.message : String(e)),
    )
  }, [setAccount])

  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>編集するには Google 連携が必要です</div>
      <div className="faint" style={{ marginBottom: 14 }}>
        {note ?? '見るだけならログインは要りません。作るときだけ連携してください。'}
      </div>
      <div ref={holder} style={{ display: 'flex', justifyContent: 'center' }} />
      {error && (
        <div className="faint" style={{ color: '#ff8b82', marginTop: 8 }}>
          {error}
        </div>
      )}
      {!isAuthConfigured() && (
        <>
          <div className="faint" style={{ marginBottom: 10 }}>
            この環境ではまだ Google 連携が設定されていません。
          </div>
          <button className="btn primary" onClick={() => setAccount(signInAsGuest())}>
            ゲストとして続ける
          </button>
        </>
      )}
    </div>
  )
}

function SetupModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (p: Project) => void
}) {
  const now = new Date()
  const [title, setTitle] = useState('')
  const [granularity, setGranularity] = useState<Granularity>('month')
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(1)
  const [day, setDay] = useState(1)
  const [stepCount, setStepCount] = useState(24)
  const [countryCount, setCountryCount] = useState(3)

  const endHint = useMemo(() => {
    const span = stepCount - 1
    switch (granularity) {
      case 'day':
        return `${stepCount}日ぶん`
      case 'month': {
        const total = year * 12 + (month - 1) + span
        return `${year}年${month}月 〜 ${Math.floor(total / 12)}年${(total % 12) + 1}月`
      }
      case 'year':
        return `${year}年 〜 ${year + span}年`
      case 'decade':
        return `${year}年 〜 ${year + span * 10}年`
      case 'century':
        return `${year}年 〜 ${year + span * 100}年`
    }
  }, [granularity, year, month, stepCount])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>新しく作る</h2>
        <p className="faint" style={{ marginTop: 0 }}>
          時間のきざみと長さは、あとから増減できますが、きざみ自体は変えられません。
        </p>

        <label className="field" style={{ marginTop: 16 }}>
          <span>タイトル</span>
          <input
            value={title}
            placeholder="例：生成AIの勢力図 2023-2026"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="field">
          <span>時間のきざみ</span>
          <div className="seg-control">
            {GRANULARITIES.map((g) => (
              <button
                key={g.value}
                className={granularity === g.value ? 'active' : ''}
                onClick={() => setGranularity(g.value)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>始まり</span>
          <div className="row">
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || 0)}
              style={{ maxWidth: 110 }}
            />
            <span className="faint">年</span>
            {(granularity === 'month' || granularity === 'day') && (
              <>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={month}
                  onChange={(e) => setMonth(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
                  style={{ maxWidth: 80 }}
                />
                <span className="faint">月</span>
              </>
            )}
            {granularity === 'day' && (
              <>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={day}
                  onChange={(e) => setDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                  style={{ maxWidth: 80 }}
                />
                <span className="faint">日</span>
              </>
            )}
          </div>
        </div>

        <label className="field">
          <span>ステップ数（きざみをいくつ並べるか）</span>
          <input
            type="number"
            min={2}
            max={2000}
            value={stepCount}
            onChange={(e) => setStepCount(Math.max(2, Math.min(2000, Number(e.target.value) || 2)))}
          />
          <span className="faint">{endHint}</span>
        </label>

        <label className="field">
          <span>はじめの国の数 {countryCount}</span>
          <input
            type="range"
            min={1}
            max={MAX_COUNTRIES}
            value={countryCount}
            onChange={(e) => setCountryCount(Number(e.target.value))}
          />
          <span className="faint">あとから途中で増やしたり減らしたりできます。</span>
        </label>

        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn ghost" onClick={onClose}>
            やめる
          </button>
          <div className="spacer" />
          <button
            className="btn primary"
            onClick={() =>
              onCreate(
                makeProject({
                  title,
                  granularity,
                  startYear: year,
                  startMonth: month,
                  startDay: day,
                  stepCount,
                  countryCount,
                }),
              )
            }
          >
            作る
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Home({ account, setAccount, onOpen, onPlay, onCreate }: Props) {
  const [projects, setProjects] = useState<Project[]>(() => listProjects())
  const [setup, setSetup] = useState(false)
  const [importMessage, setImportMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [importing, setImporting] = useState(false)
  const importInput = useRef<HTMLInputElement | null>(null)

  const importBackup = async (file: File | undefined) => {
    if (!file) return
    setImporting(true)
    setImportMessage(null)
    try {
      const source = await readProjectBackup(file)
      // Always create a new id: importing must never overwrite a work already on this device.
      const imported = duplicateProject(source, source.title || 'インポートした作品')
      saveProject(imported)
      setProjects(listProjects())
      setImportMessage({ text: `「${imported.title || '無題'}」を読み込みました。既存の作品はそのままです。` })
    } catch (error) {
      setImportMessage({
        text: error instanceof Error ? error.message : 'バックアップを読み込めませんでした',
        error: true,
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="shell">
      <div className="topbar">
        <h1>勢力図メーカー</h1>
        <div className="spacer" />
        {account && (
          <button
            className="btn sm ghost"
            onClick={() => {
              signOut()
              setAccount(null)
            }}
          >
            {account.guest ? 'ゲスト' : account.name || 'ログアウト'}
          </button>
        )}
      </div>

      <div className="home">
        <div className="hero">
          <h1>勢力図メーカー</h1>
          <p>
            国と人物の力関係が、時間とともにどう移り変わったか。業界の再編でも、勢力争いでも、
            身のまわりの人間関係でも。地図の上で動く一本の流れにして、リンクひとつで見せられます。
          </p>
        </div>

        {!account && <SignInCard setAccount={setAccount} />}
        <div className="row wrap" style={{ marginTop: account ? 0 : 12 }}>
          {account && (
            <button className="btn primary" style={{ flex: 1 }} onClick={() => setSetup(true)}>
              ＋ 新しく作る
            </button>
          )}
          <button
            className={'btn' + (!account ? ' primary' : '')}
            style={{ flex: 1 }}
            disabled={importing}
            onClick={() => importInput.current?.click()}
          >
            {importing ? '読み込み中…' : 'JSONを読み込む'}
          </button>
          <input
            ref={importInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void importBackup(file)
            }}
          />
        </div>
        {importMessage && (
          <div
            className="faint"
            style={{ color: importMessage.error ? '#ff8b82' : '#8ed6a9', marginTop: 8 }}
          >
            {importMessage.text}
          </div>
        )}

        <div className="section-title" style={{ marginTop: 24 }}>
          この端末に保存されている作品
        </div>
        {projects.length === 0 ? (
          <div className="card">
            <div className="faint">まだありません。</div>
          </div>
        ) : (
          projects.map((p) => (
            <div className="project-row" key={p.id}>
              <div className="meta">
                <b>{p.title || '無題'}</b>
                <span className="faint">
                  {p.stepCount}ステップ ／ 更新 {new Date(p.updatedAt).toLocaleDateString('ja-JP')}
                </span>
              </div>
              <button className="btn sm" onClick={() => onPlay(p.id)}>
                再生
              </button>
              {account && (
                <button className="btn sm primary" onClick={() => onOpen(p.id)}>
                  編集
                </button>
              )}
              <button
                className="btn sm"
                title="この作品をJSONファイルに保存"
                onClick={() => {
                  try {
                    downloadProjectBackup(p)
                  } catch {
                    alert('バックアップを作成できませんでした。もう一度お試しください')
                  }
                }}
              >
                バックアップ
              </button>
              <button
                className="btn sm ghost danger"
                onClick={() => {
                  if (!confirm(`「${p.title || '無題'}」を削除しますか？`)) return
                  deleteProject(p.id)
                  setProjects(listProjects())
                }}
              >
                削除
              </button>
            </div>
          ))
        )}

        <div className="faint" style={{ marginTop: 24, lineHeight: 1.8 }}>
          編集中のデータはこの端末のブラウザに保存されます。共有すると、そのときの内容がクラウドに
          コピーされ、リンクを知っている人が再生できるようになります。
          「バックアップ」で作品データをJSONファイルとして端末に保存できます。Google連携は不要です。
          「JSONを読み込む」で、保存しておいたバックアップを別作品として復元できます。読み込みで既存作品は上書きされません。
          <br />
          アップロードする画像は、あなたが権利を持っているものだけにしてください。
        </div>
      </div>

      {setup && <SetupModal onClose={() => setSetup(false)} onCreate={onCreate} />}
    </div>
  )
}
