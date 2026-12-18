import { useEffect, useMemo, useRef, useState } from 'react'
import { deleteProject, duplicateProject, listProjects, makeProject, saveProject } from '../project'
import AtlasPoster from './AtlasPoster'
import Player from './Player'
import { makeFeatured } from '../featured'
import { screeningClock, clockLabel } from '../screening'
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
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{isAuthConfigured() ? '編集には Google 連携が必要です' : 'この端末で編集する'}</div>
      <div className="faint" style={{ marginBottom: 14 }}>
        {note ?? '作品はこの端末のブラウザに保存されます。見るだけならログインは不要です。'}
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
            ゲストとして、登録せずに編集を試せます。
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
          長さはあとから変更できます。時間のきざみは作成時に決まります。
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

  const [featured] = useState(makeFeatured)
  const [watching, setWatching] = useState(false)
  const [pending, setPending] = useState<{ kind: 'copy' | 'blank' | 'edit'; id?: string } | null>(null)
  const act = (action: NonNullable<typeof pending>, signed = account) => {
    setWatching(false)
    if (!signed) { setPending(action); return }
    setPending(null)
    if (action.kind === 'copy') onCreate(duplicateProject(featured, featured.title + 'のコピー'))
    else if (action.kind === 'edit' && action.id) onOpen(action.id)
    else setSetup(true)
  }
  useEffect(() => {
    if (!pending && !setup) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPending(null); setSetup(false) } }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [pending, setup])

  const importBackup = async (file: File | undefined) => {
    if (!file) return
    setImporting(true)
    setImportMessage(null)
    try {
      const source = await readProjectBackup(file)
      // Always create a new id: importing must never overwrite a work already on this device.
      const imported = duplicateProject(source, source.title || 'インポートした作品')
      if (!saveProject(imported)) throw new Error('この端末に保存できませんでした。空き容量を確認してください。')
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

  if (watching) return <Player project={featured} onClose={() => setWatching(false)}
    onRemix={() => act({ kind: 'copy' })} remixLabel="見本をコピーして編集" />

  return (
    <div className="shell studio-home">
      <header className="topbar studio-mast">
        <div className="atlas-mark" aria-hidden="true">域</div>
        <strong>勢力図メーカー</strong><span className="mast-code" aria-hidden="true">ATLAS STUDIO</span>
        <div className="spacer" />
        {account && <button className="btn sm ghost" aria-label="ログアウト"
          title="ログアウト" onClick={() => { signOut(); setAccount(null) }}>{account.guest ? 'ゲスト' : account.name || 'ログアウト'} · 退出</button>}
      </header>

      <main className="home atlas-home">
        <div className="studio-eyebrow"><i/>動く地図の編集室</div>
        <h1 className="studio-title"><span>勢力の移り変わりを、</span><wbr/><span>一本の物語に。</span></h1>
        <p className="studio-intro">地図に人物と出来事を置き、時代ごとの変化を再生できます。</p>
        <section className="featured-film" aria-label="見本の短編">
          <div className="film-art"><AtlasPoster project={featured}/></div>
          <div className="film-copy">
            <div className="folio-number">上映見本 <span>／</span> 第一集</div>
            <h2>{featured.title}</h2>
            <p>蜀から呉へ届いた一通の書簡。二人の使節と、渡し場に市が立つまでをたどる架空の短編です。</p>
            <div className="film-specs"><span>3場面</span><span>18秒</span><span>架空地図</span></div>
            <div className="film-actions"><button className="btn primary" onClick={() => setWatching(true)}><span aria-hidden="true">▶</span> 見本を再生</button>
              <button className="btn ghost" onClick={() => act({ kind: 'copy' })}>コピーして編集</button></div>
          </div>
        </section>

        <section className="library-shelf" aria-label="この端末の作品">
          <div className="shelf-header"><div><div className="studio-eyebrow">制作棚</div><h2>この端末の作品 <small>{projects.length}</small></h2></div>
          <div className="shelf-actions"><button className="btn" onClick={() => act({ kind: 'blank' })}>＋ 白紙から作る</button>
            <button className="btn ghost" disabled={importing} onClick={() => importInput.current?.click()}>{importing ? '読み込み中…' : 'JSONを読み込む'}</button></div></div>
          <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={e=>{
            const file=e.target.files?.[0]; e.target.value=''; void importBackup(file)
          }}/>
          {importMessage && <div role="status" className={'import-status' + (importMessage.error?' warning':'')}>{importMessage.text}</div>}
          {projects.length === 0 ? <div className="empty-shelf"><span className="empty-symbol" aria-hidden="true">▤</span><div><b>作品はまだありません</b><p>見本をコピーすると、字幕や国の名前から書き換えられます。</p></div></div>
          : projects.map((p,i)=><article key={p.id} className="shelf-row">
              <div className="shelf-index" aria-hidden="true">{String(i+1).padStart(2,'0')}</div>
              <div className="shelf-meta"><b>{p.title || '無題'}</b><span>上映 {clockLabel(screeningClock(p).total)} ・ {p.stepCount}ステップ ・ {new Date(p.updatedAt).toLocaleDateString('ja-JP')}</span></div>
              <div className="shelf-tools"><button className="btn sm" onClick={()=>onPlay(p.id)}>再生</button>
              <button className="btn sm" onClick={()=>act({kind:'edit', id:p.id})}>編集</button>
              <details className="more-tools"><summary aria-label={(p.title || '無題')+'のその他の操作'}>•••</summary><div>
                <button onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');try{downloadProjectBackup(p)}catch{alert('バックアップを作成できませんでした')}}}>JSONを保存</button>
                <button className="danger" onClick={()=>{if(confirm('「'+(p.title||'無題')+'」を削除しますか？')){if (!deleteProject(p.id)) {setImportMessage({text:'この端末の作品を削除できませんでした。',error:true});return};setProjects(listProjects())}}}>作品を削除</button>
              </div></details></div></article>)}
        </section>
        <details className="storage-note"><summary>保存と共有について</summary><p>編集中のデータはこの端末のブラウザに保存されます。JSONを読み込むと別作品として復元され、既存の作品は変わりません。共有リンクを発行したときだけ、その時点の作品がサーバにコピーされます。画像は権利を持つものだけを使ってください。</p></details>
      </main>
      {pending && <div className="modal-backdrop" onClick={()=>setPending(null)}>
        <div className="modal" role="dialog" aria-modal="true" aria-label="編集を始める" onClick={e=>e.stopPropagation()}>
          <SignInCard setAccount={a=>{setAccount(a);if(a)act(pending,a)}} note={pending.kind==='copy'?'見本はそのまま残し、自分用のコピーを開きます。':undefined}/>
          <button className="btn ghost block" autoFocus onClick={()=>setPending(null)}>キャンセル</button>
        </div></div>}
      {setup && <SetupModal onClose={() => setSetup(false)} onCreate={onCreate} />}
    </div>
  )
}
