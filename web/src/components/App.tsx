import { useCallback, useEffect, useState } from 'react'
import { fetchShared } from '../lib/api'
import { currentAccount, type Account } from '../lib/auth'
import { duplicateProject, loadProject, saveProject } from '../project'
import type { Project } from '../types'
import Editor from './Editor'
import Home, { SignInCard } from './Home'
import Player from './Player'

type Route =
  | { name: 'home' }
  | { name: 'edit'; id: string }
  | { name: 'play'; id: string }
  | { name: 'shared'; id: string }

function parseHash(): Route {
  const h = location.hash.replace(/^#/, '')
  const parts = h.split('/').filter(Boolean)
  if (parts[0] === 'edit' && parts[1]) return { name: 'edit', id: parts[1] }
  if (parts[0] === 'play' && parts[1]) return { name: 'play', id: parts[1] }
  if (parts[0] === 'p' && parts[1]) return { name: 'shared', id: parts[1] }
  return { name: 'home' }
}

function go(hash: string) {
  location.hash = hash
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash)
  const [account, setAccount] = useState<Account | null>(() => currentAccount())
  const [shared, setShared] = useState<{ loading: boolean; project?: Project; error?: string }>({
    loading: false,
  })
  const [needSignIn, setNeedSignIn] = useState(false)

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (route.name !== 'shared') return
    let alive = true
    setShared({ loading: true })
    fetchShared(route.id)
      .then((project) => alive && setShared({ loading: false, project }))
      .catch((e) =>
        alive &&
        setShared({
          loading: false,
          error: e instanceof Error ? e.message : '読み込めませんでした',
        }),
      )
    return () => {
      alive = false
    }
  }, [route])

  const remix = useCallback(
    (source: Project) => {
      if (!account) {
        setNeedSignIn(true)
        return
      }
      const copy = duplicateProject(source, source.title)
      if (!saveProject(copy)) { alert('この端末に保存できませんでした。ブラウザの空き容量を確認してください。'); return }
      go('/edit/' + copy.id)
    },
    [account],
  )

  if (route.name === 'edit') {
    const project = loadProject(route.id)
    if (!project) {
      return (
        <div className="shell">
          <div className="home">
            <div className="card">この端末にその作品が見つかりませんでした。</div>
            <button className="btn primary block" onClick={() => go('/')}>
              最初にもどる
            </button>
          </div>
        </div>
      )
    }
    if (!account) {
      return (
        <div className="shell">
          <div className="home">
            <SignInCard setAccount={setAccount} />
            <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => go('/')}>
              もどる
            </button>
          </div>
        </div>
      )
    }
    return <Editor key={project.id} project={project} account={account} onExit={() => go('/')} />
  }

  if (route.name === 'play') {
    const project = loadProject(route.id)
    if (!project) {
      go('/')
      return null
    }
    return <Player project={project} onClose={() => go('/')} />
  }

  if (route.name === 'shared') {
    if (shared.loading) {
      return (
        <div className="shell">
          <div className="home">
            <div className="card">読み込んでいます…</div>
          </div>
        </div>
      )
    }
    if (shared.error || !shared.project) {
      return (
        <div className="shell">
          <div className="home">
            <div className="card">{shared.error ?? '見つかりませんでした'}</div>
            <button className="btn primary block" onClick={() => go('/')}>
              自分で作ってみる
            </button>
          </div>
        </div>
      )
    }
    return (
      <>
        <Player
          project={shared.project}
          onClose={() => go('/')}
          onRemix={() => remix(shared.project!)}
        />
        {needSignIn && (
          <div className="modal-backdrop player-login" onClick={() => setNeedSignIn(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <SignInCard
                setAccount={(a) => {
                  setAccount(a)
                  setNeedSignIn(false)
                  if (a && shared.project) {
                    const copy = duplicateProject(shared.project, shared.project.title)
                    if (!saveProject(copy)) { alert('この端末に保存できませんでした。ブラウザの空き容量を確認してください。'); return }
                    go('/edit/' + copy.id)
                  }
                }}
                note="この作品をあなたの手元にコピーして、続きから編集できます。"
              />
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <Home
      account={account}
      setAccount={setAccount}
      onOpen={(id) => go('/edit/' + id)}
      onPlay={(id) => go('/play/' + id)}
      onCreate={(p) => {
        if (!saveProject(p)) { alert('この端末に保存できませんでした。ブラウザの空き容量を確認してください。'); return }
        go('/edit/' + p.id)
      }}
    />
  )
}
