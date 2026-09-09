// ---------------------------------------------------------------------------
// 共有用の小さな API + 静的アセット配信。
// ChatGPT Sites と同じ土台（Cloudflare Workers / D1 / R2）だけで動く。
// 常駐プロセス・外部DB・WebSocket は使わない。
// ---------------------------------------------------------------------------

export interface Env {
  DB: D1Database
  MEDIA: R2Bucket
  ASSETS: Fetcher
  GOOGLE_CLIENT_ID?: string
}

const MAX_PROJECT_BYTES = 3_000_000
const MAX_IMAGE_BYTES = 2_000_000

interface Identity {
  sub: string
  email: string
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function text(message: string, status: number): Response {
  return new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })
}

/**
 * Google の ID トークンを検証する。
 * tokeninfo に問い合わせるだけの一番単純な方法。負荷が上がったら JWKS 検証に切り替える。
 */
async function verify(request: Request, env: Env): Promise<Identity | null> {
  if (!env.GOOGLE_CLIENT_ID) return null
  const auth = request.headers.get('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) return null
  const res = await fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token),
  )
  if (!res.ok) return null
  const claims = (await res.json()) as Record<string, string>
  if (env.GOOGLE_CLIENT_ID && claims.aud !== env.GOOGLE_CLIENT_ID) return null
  if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') {
    return null
  }
  if (Number(claims.exp) * 1000 < Date.now()) return null
  return { sub: claims.sub, email: claims.email ?? '' }
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12)
}

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const m = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!m) return null
  const binary = atob(m[3])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { bytes, mime: m[1] }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request)
    }

    // --- 公開: 共有された作品の読み出し ---
    const projectMatch = /^\/api\/project\/([A-Za-z0-9_-]{1,64})$/.exec(path)
    if (projectMatch && request.method === 'GET') {
      const row = await env.DB.prepare('SELECT data FROM projects WHERE id = ?')
        .bind(projectMatch[1])
        .first<{ data: string }>()
      if (!row) return text('見つかりませんでした', 404)
      return new Response('{"project":' + row.data + '}', {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=60',
        },
      })
    }

    // --- 公開: 画像 ---
    const imgMatch = /^\/api\/img\/([A-Za-z0-9._-]{1,120})$/.exec(path)
    if (imgMatch && request.method === 'GET') {
      const object = await env.MEDIA.get('img/' + imgMatch[1])
      if (!object) return text('見つかりませんでした', 404)
      return new Response(object.body, {
        headers: {
          'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
          'cache-control': 'public, max-age=31536000, immutable',
        },
      })
    }

    // --- ここから先はログインが要る ---
    if (path === '/api/upload' && request.method === 'POST') {
      const who = await verify(request, env)
      if (!who) return text('ログインが必要です', 401)
      const body = (await request.json().catch(() => null)) as { dataUrl?: string } | null
      const decoded = body?.dataUrl ? decodeDataUrl(body.dataUrl) : null
      if (!decoded) return text('画像を読み取れませんでした', 400)
      if (decoded.bytes.byteLength > MAX_IMAGE_BYTES) return text('画像が大きすぎます', 413)
      const name = (await sha256Hex(decoded.bytes)).slice(0, 32) + '.' + EXT[decoded.mime]
      await env.MEDIA.put('img/' + name, decoded.bytes, {
        httpMetadata: { contentType: decoded.mime },
      })
      return json({ url: '/api/img/' + name })
    }

    if (path === '/api/share' && request.method === 'POST') {
      const who = await verify(request, env)
      if (!who) return text('ログインが必要です', 401)
      const body = (await request.json().catch(() => null)) as { project?: unknown } | null
      if (!body?.project) return text('データがありません', 400)
      const data = JSON.stringify(body.project)
      if (data.length > MAX_PROJECT_BYTES) return text('データが大きすぎます', 413)
      const title = String((body.project as { title?: string }).title ?? '').slice(0, 120)
      const id = newId()
      await env.DB.prepare(
        'INSERT INTO projects (id, owner, title, data, created_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(id, who.sub, title, data, Date.now())
        .run()
      return json({ id })
    }

    return text('そのAPIはありません', 404)
  },
}
