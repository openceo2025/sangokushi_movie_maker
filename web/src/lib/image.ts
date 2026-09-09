const MAX_EDGE = 320
const RIGHTS_KEY = 'skm.rights.ack'

export function hasAcknowledgedRights(): boolean {
  try {
    return localStorage.getItem(RIGHTS_KEY) === '1'
  } catch {
    return false
  }
}

export function acknowledgeRights() {
  try {
    localStorage.setItem(RIGHTS_KEY, '1')
  } catch {
    /* 保存できなくても致命的ではない */
  }
}

/** アイコン用に縮小する。透過が要る形式は PNG、それ以外は JPEG。 */
export function fileToIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('画像を読み込めませんでした'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('画像を読み込めませんでした'))
      img.onload = () => {
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('画像を処理できませんでした'))
          return
        }
        const keepAlpha = file.type === 'image/png' || file.type === 'image/gif'
        if (!keepAlpha) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, w, h)
        }
        ctx.drawImage(img, 0, 0, w, h)
        resolve(keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
