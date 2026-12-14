import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import server from '../index.cjs'
import { recentChat, reaction } from '../../src/model.ts'
import { toWave } from '../../src/services/wave.ts'

const identity = { level: 5, who: 2, language: 'hinglish' }
const signal = () => AbortSignal.timeout(4000)
const audio = Uint8Array.from(Buffer.from('0000ftypM4A test-sample')).buffer
async function start(t, key, request, international = '') {
  const app = server(key, request, undefined, international)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  process.env.EXPO_PUBLIC_NIBLOFT_API = origin
  const client = await import('../../src/services/api.ts?server=' + app.address().port)
  delete process.env.EXPO_PUBLIC_NIBLOFT_API
  return { ...client, origin }
}

test('phone to API to Sarvam covers transcription, LLM context and spoken replies', async (t) => {
  const calls = []
  const mobile = await start(t, 'test-only', async (url, o) => {
    assert.equal(o.headers['api-subscription-key'], 'test-only')
    calls.push(url)
    if (url.endsWith('/speech-to-text')) {
      assert.equal(o.body.get('model'), 'saaras:v4')
      assert.equal(o.body.get('language_code'), 'hi-IN')
      assert.equal(o.body.get('mode'), 'codemix')
      assert.equal(o.body.get('file').type, 'audio/mp4')
      return Response.json({ transcript: 'hello dost' })
    }
    const body = JSON.parse(o.body)
    if (url.endsWith('/v2/chat/completions')) {
      assert.equal(body.model, 'sarvam-105b-conversations')
      assert.equal(body.messages.at(-1).content, 'hello dost')
      assert.match(body.messages[0].content, /Inky/)
      assert.match(body.messages[0].content, /No advice/)
      assert.match(body.messages[0].content, /Hinglish/)
      assert.equal(body.messages.length, 12)
      return Response.json({ choices: [{ message: { content: 'I hear you.' } }] })
    }
    assert.equal(body.model, 'bulbul:v4-flash')
    assert.equal(body.text, 'I hear you.')
    assert.equal(body.speaker, 'ishita_enhi_companion')
    return new Response(new Uint8Array([0, 0, 3, 1]), { headers: { 'content-type': 'audio/pcm' } })
  })
  assert.equal(await mobile.checkProvider('Sarvam', signal()), true)
  assert.equal(await mobile.checkProvider('OpenAI', signal()), false)
  assert.deepEqual(calls, [])
  const words = await mobile.transcribe(identity, audio, signal())
  assert.equal(calls.length, 1)
  const answer = await mobile.ask(identity, words, Array(20).fill('history'), true, 'Sarvam', signal())
  const result = await mobile.synthesize(identity, answer, 'Sarvam', signal())
  const wav = Buffer.from(toWave(result.pcm, result.rate))
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(24), 24000)
  assert.equal(wav.readUInt32LE(40), 4)
  assert.deepEqual([...wav.subarray(44)], [0, 0, 3, 1])
  assert.deepEqual(calls, [
    'https://api.sarvam.ai/speech-to-text',
    'https://api.sarvam.ai/v2/chat/completions',
    'https://api.sarvam.ai/text-to-speech/stream',
  ])
})
test('no credentials or a different configured provider cannot silently redirect chat', async (t) => {
  let sent = 0
  const mobile = await start(
    t,
    '',
    async () => {
      sent++
    },
    'international-test',
  )
  assert.equal(await mobile.checkProvider('Sarvam', signal()), false)
  await assert.rejects(mobile.ask(identity, 'Hi', [], false, 'Sarvam', signal()))
  await assert.rejects(mobile.transcribe(identity, audio, signal()))
  assert.equal(sent, 0)
})
test('reject school profiles, unrecognized audio and untrusted origins before provider calls', async (t) => {
  let sent = 0
  const mobile = await start(t, 'test-only', async () => {
    sent++
  })
  const post = (level, body, origin = mobile.origin) =>
    fetch(mobile.origin + '/transcribe?language=en-IN&level=' + level, {
      method: 'POST',
      body,
      headers: { Origin: origin, 'Content-Type': 'audio/mp4' },
    })
  assert.equal((await post(4, audio)).status, 400)
  assert.equal((await post(5, 'invalid')).status, 400)
  assert.equal((await post(6, audio, 'https://example.org')).status, 403)
  assert.equal((await post(7, new Uint8Array(1500001))).status, 413)
  assert.equal(sent, 0)
})
test('only live paired turns leave the phone, and distress overrides celebration', () => {
  const pair = (text, remote) => [
    { mine: true, text, remote },
    { mine: false, text: 'reply', remote },
  ]
  assert.deepEqual(
    recentChat([...pair('private', false), ...pair('hello', true), ...pair('unsent', true).slice(0, 1)]),
    ['hello', 'reply'],
  )
  assert.equal(reaction('danger', false), 2)
  assert.equal(reaction('happy', true), 2)
  assert.equal(reaction('happy', false), 4)
  assert.equal(reaction('sad', false), 3)
  assert.throws(() => toWave(new ArrayBuffer(3), 24000))
})
