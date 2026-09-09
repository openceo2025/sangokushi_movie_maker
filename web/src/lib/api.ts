import { isProject } from '../project'
import type { Project } from '../types'

// ---------------------------------------------------------------------------
// クラウドは「共有」だけに使う。編集中のデータは端末のブラウザストレージ。
// 共有時に、埋め込みの画像をサーバへ上げて URL に差し替える。
// ---------------------------------------------------------------------------

const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '/api').replace(/\/$/, '')

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, init)
  } catch {
    throw new ApiError('サーバに接続できませんでした')
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new ApiError(text || 'サーバがエラーを返しました (' + res.status + ')')
  }
  return (await res.json()) as T
}

function authHeaders(token: string): Record<string, string> {
  return token ? { Authorization: 'Bearer ' + token } : {}
}

export async function uploadImage(dataUrl: string, token: string): Promise<string> {
  const out = await request<{ url: string }>('/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ dataUrl }),
  })
  return out.url
}

async function externalize(project: Project, token: string): Promise<Project> {
  const copy: Project = structuredClone(project)
  const cache = new Map<string, string>()
  const push = async (value: string | null): Promise<string | null> => {
    if (!value || !value.startsWith('data:')) return value
    const cached = cache.get(value)
    if (cached) return cached
    const url = await uploadImage(value, token)
    cache.set(value, url)
    return url
  }
  for (const w of copy.warlords) w.icon = await push(w.icon)
  for (const c of copy.countries) {
    for (const k of c.keys) k.icon = await push(k.icon)
  }
  return copy
}

export async function shareProject(
  project: Project,
  token: string,
): Promise<{ id: string; url: string }> {
  const payload = await externalize(project, token)
  const out = await request<{ id: string }>('/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ project: payload }),
  })
  return { id: out.id, url: shareUrl(out.id) }
}

export async function fetchShared(id: string): Promise<Project> {
  const out = await request<{ project: unknown }>('/project/' + encodeURIComponent(id))
  if (!isProject(out.project)) throw new ApiError('共有データを読み取れませんでした')
  return out.project
}

export function shareUrl(id: string): string {
  const base = location.origin + location.pathname.replace(/index\.html$/, '')
  return base + '#/p/' + id
}
