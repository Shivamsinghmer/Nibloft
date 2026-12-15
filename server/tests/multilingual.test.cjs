'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { fromEnvironment } = require('../index.cjs')
const { pcm24 } = require('../system-speech.cjs')
const languages = require('../../src/data/languages.json')
const { wrongScript } = require('../messages.cjs')
test('language checks distinguish accidental script switches from quotes and names', () => {
  assert.equal(wrongScript('tr-TR', 'Ne kadar harika! Bu خبرi dinledim.', ''), true)
  assert.equal(wrongScript('ja-JP', '今日は何かあったの？', ''), false)
  assert.equal(wrongScript('fa-IR', 'تولدت مبارک!', ''), false)
  assert.equal(wrongScript('el-GR', 'This is in English.', ''), true)
  assert.equal(wrongScript('es-ES', '¿Qué significa hola en 日本語?', '日本語'), false)
  assert.equal(wrongScript('fr-FR', 'Bonjour, Fatima !', ''), false)
})

test('all 24 international languages support the explicitly approved primary account and mascot', async (t) => {
  let calls = 0,
    prompt
  const app = fromEnvironment({ SARVAM_API_KEY: 'test-only' }, async (url, options) => {
    calls++
    assert.ok(url.endsWith('/v2/chat/completions'))
    prompt = JSON.parse(options.body).messages[0].content
    return Response.json({ choices: [{ message: { content: 'OK' } }] })
  })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  const base = { language: 'es-ES', who: 0, history: [], text: 'Hola', level: 5, provider: 'Sarvam' }
  const send = (extra, path = '/chat') =>
    fetch(origin + path, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, ...extra }),
    })
  const health = await (await fetch(origin + '/health')).json()
  assert.equal(health.multilingualChat, true)
  assert.equal(health.international, false)
  for (const [language, name, , script, examples, group] of languages) {
    if (group !== 'world') continue
    for (let who = 0; who < 3; who++) {
      const r = await send({ language, who, text: examples[0] })
      assert.deepEqual(await r.json(), { reply: 'OK' })
      for (const word of [name, script, language, ['Zippy', 'Folio', 'Inky'][who]])
        assert.ok(prompt.includes(word), word)
    }
  }
  for (const path of ['/chat', '/speak']) {
    assert.equal((await send({ level: 4 }, path)).status, 400)
    assert.equal((await send({ provider: 'OpenAI' }, path)).status, 503)
    assert.equal((await send({ provider: undefined }, path)).status, 503)
  }
  assert.equal(calls, 72)
})
test('speech fallback converts 22.05 kHz mono WAV and rejects invalid audio', () => {
  const wav = Buffer.alloc(44 + 4410)
  wav.write('RIFF')
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(22050, 24)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeInt16LE(1000, 44)
  const out = pcm24(wav)
  assert.equal(out.length, 4800)
  assert.equal(out.readInt16LE(), 1000)
  assert.throws(() => pcm24(wav.subarray(1)))
  wav.writeUInt16LE(2, 22)
  assert.throws(() => pcm24(wav))
})
