import assert from 'node:assert/strict'
import { build } from '../web/node_modules/esbuild/lib/main.js'

async function load(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'node' })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const { downloadProjectBackup, parseProjectBackup } = await load('web/src/lib/backup.ts')
const { makeProject, loadProject } = await load('web/src/project.ts')
const saved = makeProject({ title: '保存済み', granularity: 'month', startYear: 2026, startMonth: 1, startDay: 1, stepCount: 24, countryCount: 3 })
saved.countries[0].keys[0].icon = 'data:image/png;base64,aGVsbG8='
saved.captions = [{ id: 'caption', start: 0, end: 5, text: '日本語の字幕🌸' }]
saved.extraFutureField = { preserved: true }
const raw = JSON.stringify({ [saved.id]: saved })
globalThis.localStorage = {
  getItem(key) { assert.equal(key, 'skm.projects.v1'); return raw },
  setItem() { assert.fail('Backup must not write browser storage') },
  removeItem() { assert.fail('Backup must not remove browser storage') },
  clear() { assert.fail('Backup must not clear browser storage') },
}
assert.deepEqual(loadProject(saved.id), saved)
const current = structuredClone(saved)
current.title = '最新の編集:/作品'
let blob, clicked = false, removed = false, cleanup
URL.createObjectURL = (value) => { blob = value; return 'blob:backup-test' }
URL.revokeObjectURL = (value) => assert.equal(value, 'blob:backup-test')
const anchor = { click() { clicked = true }, remove() { removed = true } }
globalThis.document = { createElement() { return anchor }, body: { appendChild() {} } }
globalThis.window = { setTimeout(fn) { cleanup = fn } }
const before = JSON.stringify(current)
downloadProjectBackup(current)
const backup = JSON.parse(await blob.text())
assert.deepEqual(backup.project, current)
assert.equal(backup.format, 'seiryokuzu-project-backup')
assert.equal(backup.version, 1)
assert.deepEqual(parseProjectBackup(JSON.stringify(backup)), current)
assert.throws(() => parseProjectBackup('{}'), /バックアップ/)
assert.throws(() => parseProjectBackup('not json'), /JSON/)
assert.equal(JSON.stringify(current), before)
assert.deepEqual(loadProject(saved.id), saved)
assert.ok(clicked && removed)
assert.ok(anchor.download.endsWith('.json'))
assert.ok(!/[<>:"/\\|?*]/.test(anchor.download))
cleanup()
anchor.click = () => { throw new Error('download unavailable') }
assert.throws(() => downloadProjectBackup(current), /download unavailable/)
assert.deepEqual(loadProject(saved.id), saved)
console.log('PASS: existing storage loads unchanged; latest edits, images, Japanese text and unknown fields survive export; download failure leaves data intact.')
