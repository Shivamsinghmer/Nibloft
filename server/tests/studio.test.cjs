const { test } = require('node:test')
const assert = require('node:assert/strict')
const { studioVoices } = require('../studio.cjs')
const { liveReplies } = require('../live-reply.cjs')
const { cartoonVoice, performanceText } = require('../cartoon.cjs')
const names = ['zippy', 'folio', 'inky', 'lumi', 'dash']
const env = {
  FISH_VOICES_ENABLED: '1',
  FISH_API_KEY: 'test',
  ...Object.fromEntries(names.map((id, i) => ['FISH_VOICE_' + id.toUpperCase(), String(i).repeat(32)])),
}
const sample = { studio: true, who: 0, level: 5, language: 'en-IN', text: 'A tiny step!' }
const pcm = () => new Response(new Uint8Array(6500), { headers: { 'content-type': 'audio/pcm' } })

test('five studio IDs, no history, no student identifiers and no arbitrary model', async () => {
  const requests = []
  const studio = studioVoices(env, async (url, opts) => {
    requests.push([url, JSON.parse(opts.body)])
    return pcm()
  })
  for (const [idx, name] of names.entries()) {
    const data = {
      ...sample,
      who: [0, 1, 2, 2, 0][idx],
      companion: idx > 2 ? name : undefined,
      history: ['prior'],
      reference_id: 'unsafe',
      owner: 'other',
    }
    const audio = await studio(data, AbortSignal.timeout(3000), false, true)
    let count = 0
    for await (const chunk of audio) count += chunk.length
    assert.equal(count, cartoonVoice(name)(Buffer.alloc(6500), true).length)
    assert.deepEqual(requests[idx], [
      'https://api.fish.audio/v1/tts',
      {
        reference_id: String(idx).repeat(32),
        text: performanceText(name, sample.text),
        format: 'pcm',
        sample_rate: 24000,
        latency: 'normal',
        normalize: true,
      },
    ])
  }
})
test('studio skips opt-outs, private data, young profiles, Pro misuse and unsupported languages', async () => {
  let calls = 0
  const studio = studioVoices(env, async () => {
    calls++
    return pcm()
  })
  assert.equal(studioVoices({ ...env, FISH_VOICES_ENABLED: '0' }, fetch), undefined)
  for (const change of [
    { studio: false },
    { studio: 'true' },
    { level: 4 },
    { companion: 'dash' },
    { companion: 'lumi' },
    { who: 4 },
    { language: 'sw-KE' },
    { text: 'Please email user@example.org' },
  ])
    assert.equal(await studio({ ...sample, ...change }, AbortSignal.timeout(3000), true, false), undefined)
  assert.equal(calls, 0)
})
test('failed synthesis can fall back before playback, midstream failure cannot restart it', async () => {
  const signal = AbortSignal.timeout(3000)
  const first = studioVoices(env, async () => new Response('busy', { status: 429 }))
  assert.equal(await first(sample, signal, true), undefined)
  const later = studioVoices(
    env,
    async () => new Response(new Uint8Array(6001), { headers: { 'Content-Type': 'audio/pcm' } }),
  )
  const body = await later(sample, signal, true)
  const block = (await body.next()).value
  assert.ok(block.length > 0 && block.length % 2 === 0)
  await assert.rejects(body.next(), /truncated/)
})
test('live socket labels studio PCM on the first frame and honors the Pro selection', async () => {
  const events = []
  const calls = []
  const studio = studioVoices(env, async (url, init) => {
    calls.push(JSON.parse(init.body))
    return pcm()
  })
  const chat = async () => Response.json({ choices: [{ message: { content: 'Water bends light.' } }] })
  const prepare = liveReplies('test', chat, () => () => {}, studio)
  const run = prepare(
    { ...sample, history: [], companion: 'dash', paid: true },
    'Why does water sparkle?',
    AbortSignal.timeout(3000),
    (e) => events.push(e),
  )
  await run()
  assert.equal(events[0].studio, true)
  assert.equal(events.at(-1).event, 'done')
  assert.equal(calls[0].reference_id, '4'.repeat(32))
  assert.equal(calls[0].latency, 'low')
  assert.equal(calls[0].text, performanceText('dash', 'Water bends light.'))
  assert.equal(events[0].reply, 'Water bends light.')
})

test('acting cues come only from the cast, with no inline overrides or clipped lines', () => {
  const lines = names.map((name) => performanceText(name, '[laugh] <shout>Hello</shout>'))
  assert.equal(new Set(lines).size, names.length)
  for (const line of lines) assert.match(line, /^\[[^\[\]]+\] [^<>\[\]]+Hello/)
  const long = 'x'.repeat(3000)
  assert.equal(performanceText('inky', long), long)
  assert.equal(performanceText('dash', '[]'), '')
})

test('all five characters sound identical across packet splits, even inside samples', () => {
  const raw = Buffer.alloc(48000)
  for (let i = 0; i < raw.length / 2; i++) {
    raw.writeInt16LE(Math.round(20000 * Math.sin(i * 0.06) * Math.sin(i * 0.0004)), 2 * i)
  }
  const results = new Set()
  for (const name of names) {
    const expected = cartoonVoice(name)(raw, true)
    const shape = cartoonVoice(name)
    const blocks = []
    let pos = 0
    for (const size of [1, 0, 3, 17, 401, 3840, 12001, 1309, raw.length]) {
      blocks.push(shape(raw.subarray(pos, pos + size)))
      pos += size
    }
    blocks.push(shape(Buffer.alloc(0), true))
    assert.deepEqual(Buffer.concat(blocks), expected)
    assert.ok(expected.length > raw.length * 0.8 && expected.length < raw.length * 1.1)
    results.add(expected.length)
    const end = Buffer.alloc(2400)
    end.writeInt16LE(19000, end.length - 2)
    assert.ok(cartoonVoice(name)(end, true).subarray(-30).some(Boolean))
  }
  assert.equal(results.size, names.length)
})
