// ---------------------------------------------------------------------------
// 閲覧はログイン不要。編集に入るときだけ Google 連携を必須にする。
// クライアント ID が未設定のときは「ゲスト」で動かして、UI は同じ経路を通す。
// ---------------------------------------------------------------------------

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? ''
const ACCOUNT_KEY = 'skm.account'

export interface Account {
  sub: string
  name: string
  email: string
  picture: string
  token: string
  guest?: boolean
}

export function isAuthConfigured(): boolean {
  return CLIENT_ID.length > 0
}

export function currentAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    return raw ? (JSON.parse(raw) as Account) : null
  } catch {
    return null
  }
}

function persist(account: Account | null) {
  try {
    if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
    else localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    /* ignore */
  }
}

export function signOut() {
  persist(null)
  const g = (window as any).google
  try {
    g?.accounts?.id?.disableAutoSelect?.()
  } catch {
    /* ignore */
  }
}

export function signInAsGuest(): Account {
  const account: Account = {
    sub: 'guest',
    name: 'ゲスト',
    email: '',
    picture: '',
    token: '',
    guest: true,
  }
  persist(account)
  return account
}

function decodeJwt(token: string): Record<string, any> {
  const payload = token.split('.')[1]
  const json = decodeURIComponent(
    atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
      .split('')
      .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
      .join(''),
  )
  return JSON.parse(json)
}

let scriptPromise: Promise<void> | null = null

function loadGis(): Promise<void> {
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    if ((window as any).google?.accounts?.id) {
      resolve()
      return
    }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Google のスクリプトを読み込めませんでした'))
    document.head.appendChild(s)
  })
  return scriptPromise
}

/** 公式ボタンを描画する。One Tap より確実に出るのでこちらを使う。 */
export async function renderGoogleButton(
  container: HTMLElement,
  onAccount: (account: Account) => void,
): Promise<void> {
  if (!isAuthConfigured()) throw new Error('Google クライアント ID が未設定です')
  await loadGis()
  const g = (window as any).google
  g.accounts.id.initialize({
    client_id: CLIENT_ID,
    callback: (response: { credential: string }) => {
      const claims = decodeJwt(response.credential)
      const account: Account = {
        sub: String(claims.sub ?? ''),
        name: String(claims.name ?? ''),
        email: String(claims.email ?? ''),
        picture: String(claims.picture ?? ''),
        token: response.credential,
      }
      persist(account)
      onAccount(account)
    },
  })
  container.innerHTML = ''
  g.accounts.id.renderButton(container, {
    theme: 'filled_blue',
    size: 'large',
    shape: 'pill',
    text: 'continue_with',
    locale: 'ja',
    width: 260,
  })
}
