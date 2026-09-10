import { isProject } from '../project'
import type { Project } from '../types'

/** Read only: export the current editor snapshot, including embedded images. */
export function downloadProjectBackup(project: Project): void {
  const exportedAt = new Date().toISOString()
  const contents = JSON.stringify({
    format: 'seiryokuzu-project-backup',
    version: 1,
    exportedAt,
    project,
  }, null, 2)
  const blob = new Blob([contents + '\n'], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const title = (project.title || '無題').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 80)
  link.href = url
  link.download = `${title}-backup-${exportedAt.replace(/[:.]/g, '-')}.json`
  link.hidden = true
  try {
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    // Give the browser time to consume the download before releasing the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

/** Validate an exported JSON document without touching browser storage. */
export function parseProjectBackup(contents: string): Project {
  let value: unknown
  try {
    value = JSON.parse(contents)
  } catch {
    throw new Error('JSONファイルを読み取れませんでした')
  }
  if (
    !value ||
    typeof value !== 'object' ||
    (value as { format?: unknown }).format !== 'seiryokuzu-project-backup' ||
    (value as { version?: unknown }).version !== 1 ||
    !isProject((value as { project?: unknown }).project)
  ) {
    throw new Error('このファイルは勢力図メーカーのバックアップではありません')
  }
  return (value as { project: Project }).project
}

export async function readProjectBackup(file: File): Promise<Project> {
  if (file.size > 50 * 1024 * 1024) throw new Error('ファイルが大きすぎます')
  return parseProjectBackup(await file.text())
}
