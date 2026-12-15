import test from 'node:test'
import assert from 'node:assert/strict'
import {
  approveProvider,
  emptyPairing,
  liveEligible,
  readPairing,
  retryDelay,
} from '../src/services/livePreference.ts'

const origin = 'https://nibloft-api-production.up.railway.app'
const code = 'x'.repeat(40)

test('only verified-format production preview pairings migrate to Sarvam', () => {
  assert.deepEqual(readPairing(code, origin), { code, providers: ['Sarvam'] })
  assert.deepEqual(readPairing(code, 'https://example.org'), emptyPairing())
  for (const raw of [null, '', 'null', 'broken', '{"code":', '{"providers":["Sarvam"]}'])
    assert.deepEqual(readPairing(raw, origin), emptyPairing())
})

test('offline choice survives restart and approval is scoped to the provider, code and origin', () => {
  const off = { code, providers: [] }
  const record = JSON.stringify({ ...off, origin })
  assert.deepEqual(readPairing(record, origin), off)
  const first = approveProvider(off, code, 'Sarvam')
  assert.deepEqual(first.providers, ['Sarvam'])
  assert.deepEqual(approveProvider(first, code, 'Sarvam'), first)
  assert.deepEqual(approveProvider(first, code, 'OpenAI').providers, ['Sarvam', 'OpenAI'])
  assert.deepEqual(approveProvider(first, 'y'.repeat(40), 'OpenAI').providers, ['OpenAI'])
  assert.deepEqual(readPairing(JSON.stringify({ ...first, origin }), 'https://example.org'), emptyPairing())
})

test('unfinished onboarding, restricted sessions and school profiles cannot reconnect', () => {
  for (const level of [-1, 0, 1, 2, 3, 4, 8, 99]) assert.equal(liveEligible(true, level, false), false)
  for (const level of [5, 6, 7]) {
    assert.equal(liveEligible(false, level, false), false)
    assert.equal(liveEligible(true, level, true), false)
    assert.equal(liveEligible(true, level, false), true)
  }
})

test('connection retries back off and cap at one minute', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 1000].map(retryDelay), [3000, 6000, 12000, 24000, 48000, 60000, 60000])
})
