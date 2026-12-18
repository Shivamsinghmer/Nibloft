import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'

test('call timings count first playback separately from first packet without printing private logs', () => {
  const run = (input) => spawnSync(process.execPath, ['scripts/call-timing.mjs'], { input, encoding: 'utf8' })
  const result = run(
    'D/NibloftTiming( 123): reply ms=999\nD NibloftTiming: reply ms=1000\nD NibloftTiming: socket ms=120\nprivate data\nD NibloftTiming: failed ms=1800\n',
  )
  assert.equal(result.status, 0)
  const data = JSON.parse(result.stdout)
  assert.equal(data.measuredReplies, 2)
  assert.equal(data.playbackBelowOneSecond, 1)
  assert.equal(data.events.reply.p95Ms, 1000)
  assert.equal(data.events.failed.count, 1)
  assert.doesNotMatch(result.stdout, /private/)
  assert.equal(run('D NibloftTiming: socket ms=200\n').status, 1)
})
