import assert from 'node:assert/strict'
import { build } from '../web/node_modules/esbuild/lib/main.js'

const result = await build({
  entryPoints: ['web/src/duration.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
})
const { durationAt, durationKeysFor, normalizeDurationKeys, speedPercentFromSeconds, upsertDurationKey } =
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))

const project = { stepCount: 12, stepSeconds: 0.6 }
assert.equal(durationAt(project, 0), 0.6)
assert.equal(durationAt(project, 5), 0.6)
const keyed = upsertDurationKey(project, 4, 1.2)
assert.equal(durationAt(keyed, 3), 0.6)
assert.equal(durationAt(keyed, 4), 1.2)
assert.equal(durationAt(keyed, 11), 1.2)
assert.equal(speedPercentFromSeconds(durationAt(keyed, 4)), 50)
assert.deepEqual(durationKeysFor(normalizeDurationKeys(keyed, 4)), [
  { t: 0, seconds: 0.6 },
])
const defaultKey = upsertDurationKey(project, 0, 0.3)
assert.equal(defaultKey.stepSeconds, 0.3)
assert.equal(durationAt(defaultKey, 11), 0.3)
console.log('PASS: duration keys inherit until the next key, preserve old projects, and map 100% speed to 0.6 seconds.')
