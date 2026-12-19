import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import server from '../index.cjs'
import { recentChat, reaction } from '../../src/model.ts'
import { toWave } from '../../src/services/wave.ts'

const identity = { level: 5, who: 2, language: 'hi-IN' }
const signal = () => AbortSignal.timeout(4000)
const audio = Uint8Array.from(Buffer.from('0000ftypM4A test-sample')).buffer
async function start(t, key, request, international = '', speechToTextKey, workspace = {}) {
  const app = server.fromEnvironment(
    {
      SARVAM_API_KEY: key,
      SARVAM_STT_API_KEY: speechToTextKey,
      OPENAI_API_KEY: international,
      ...workspace,
    },
    request,
  )
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  process.env.EXPO_PUBLIC_NIBLOFT_API = origin
  const client = await import('../../src/services/api.ts?server=' + app.address().port)
  delete process.env.EXPO_PUBLIC_NIBLOFT_API
  return { ...client, origin }
}

test('the Android client opens only the selected committed agent without exposing credentials', async (t) => {
  const requests = []
  const mobile = await start(
    t,
    'models',
    async (url, options) => {
      requests.push([url, options.headers, options.redirect])
      return Response.json({ url: 'wss://apps.sarvam.ai/session?token=abc%2Bdef', reference_id: 'private' })
    },
    '',
    undefined,
    {
      SARVAM_AGENT_API_KEY: 'workspace-key',
      SARVAM_AGENT_ORG_ID: 'org',
      SARVAM_AGENT_WORKSPACE_ID: 'space',
      SARVAM_AGENT_ZIPPY: 'sprite@2',
      SARVAM_AGENT_FOLIO: 'book@3',
      SARVAM_AGENT_INKY: 'star@4',
    },
  )
  assert.equal(await mobile.agentAvailable(2, signal()), true)
  const health = await (await fetch(mobile.origin + '/health')).text()
  assert.doesNotMatch(health, /workspace-key|star|book|sprite/)
  for (const other of [{ level: 4 }, { language: 'fr-FR' }, { who: 3 }]) {
    await assert.rejects(mobile.agentSession({ ...identity, ...other }, signal()))
  }
  assert.equal(requests.length, 0)
  const ids = new Set()
  for (const [who, name] of ['sprite', 'book', 'star'].entries()) {
    const session = await mobile.agentSession({ ...identity, who }, signal())
    assert.equal(session.language, 'Hindi')
    assert.match(session.url, /^wss:\/\/apps\.sarvam\.ai\/session\?token=abc%2Bdef&/)
    const params = new URL(session.url).searchParams
    assert.equal(params.get('output_sample_rate'), '16000')
    ids.add(params.get('user_identifier'))
    assert.deepEqual(requests[who], [
      'https://apps.sarvam.ai/api/app-runtime/orgs/org/workspaces/space/apps/' +
        name +
        '/url?interaction_type=call&version=' +
        (who + 2),
      { 'X-API-Key': 'workspace-key' },
      'error',
    ])
  }
  assert.equal(ids.size, 3)
})

test('missing agent slots and untrusted session URLs fail closed', async (t) => {
  let calls = 0
  const mobile = await start(
    t,
    'model',
    async () => {
      calls++
      return Response.json({ url: 'wss://apps.sarvam.ai.attacker.invalid/voice' })
    },
    '',
    undefined,
    {
      SARVAM_AGENT_API_KEY: 'agent',
      SARVAM_AGENT_ORG_ID: 'org',
      SARVAM_AGENT_WORKSPACE_ID: 'space',
      SARVAM_AGENT_ZIPPY: '../../other@1',
      SARVAM_AGENT_INKY: 'night@1',
    },
  )
  for (const who of [0, 1, 2]) await assert.rejects(mobile.agentSession({ ...identity, who }, signal()))
  assert.equal(calls, 1)
})

test('a dedicated STT key is used only for transcription, including when the main key fails', async (t) => {
  const calls = []
  const mobile = await start(
    t,
    'chat-test',
    async (url, options) => {
      const key = options.headers['api-subscription-key']
      calls.push([new URL(url).pathname, key])
      if (url.endsWith('/speech-to-text')) return Response.json({ transcript: 'voice sample' })
      return new Response('provider error', { status: 403 })
    },
    '',
    ' speech-test ',
  )
  assert.equal(await mobile.transcribe(identity, audio, signal()), 'voice sample')
  await assert.rejects(mobile.ask(identity, 'hello', [], false, 'Sarvam', signal()))
  await assert.rejects(mobile.synthesize(identity, 'hello', 'Sarvam', signal()))
  assert.deepEqual(calls, [
    ['/speech-to-text', 'speech-test'],
    ['/v2/chat/completions', 'chat-test'],
    ['/text-to-speech/stream', 'chat-test'],
  ])
  const health = await (await fetch(mobile.origin + '/health')).text()
  assert.doesNotMatch(health, /speech-test|chat-test/)
})

test('phone to API to Sarvam covers transcription, LLM context and spoken replies', async (t) => {
  const calls = []
  const mobile = await start(t, 'test-only', async (url, o) => {
    assert.equal(o.headers['api-subscription-key'], 'test-only')
    calls.push(url)
    if (url.endsWith('/speech-to-text')) {
      assert.equal(o.body.get('model'), 'saaras:v4')
      assert.equal(o.body.get('language_code'), 'hi-IN')
      assert.equal(o.body.get('mode'), 'transcribe')
      assert.equal(o.body.get('file').type, 'audio/mp4')
      return Response.json({ transcript: 'hello dost' })
    }
    const body = JSON.parse(o.body)
    if (url.endsWith('/v2/chat/completions')) {
      assert.equal(body.model, 'sarvam-105b-conversations')
      assert.equal(body.messages.at(-1).content, 'hello dost')
      assert.match(body.messages[0].content, /Inky/)
      assert.match(body.messages[0].content, /No advice/)
      assert.match(body.messages[0].content, /Hindi using Devanagari/)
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
test('streamed calls frame validated text before speech and preserve individual voices', async (t) => {
  const mobile = await start(t, 'test-only', async (url, opts) => {
    if (url.endsWith('/chat/completions'))
      return Response.json({ choices: [{ message: { content: 'Rain scatters sunlight. Want more?' } }] })
    assert.equal(JSON.parse(opts.body).text, 'Rain scatters sunlight.')
    return new Response(new Uint8Array(12000), { headers: { 'Content-Type': 'audio/pcm' } })
  })
  const result = await mobile.callStream(identity, 'What is a rainbow?', [], [], signal(), fetch)
  assert.equal(result.headers.get('content-type'), 'application/x-nibloft-call')
  const bytes = Buffer.from(await result.arrayBuffer())
  const at = bytes.indexOf(10)
  assert.equal(JSON.parse(bytes.subarray(0, at)).reply, 'Rain scatters sunlight.')
  assert.equal(bytes.length - at - 1, 12000)
})
test('call turns accept only bounded 16 kHz mono WAV before transcription', async (t) => {
  let sent = 0
  const mobile = await start(t, 'test-only', async (_, o) => {
    sent++
    assert.equal(o.body.get('file').type, 'audio/wav')
    return Response.json({ transcript: 'one minute' })
  })
  const pcm = new ArrayBuffer(6400)
  const clip = toWave(pcm, 16000)
  assert.equal(await mobile.transcribe(identity, clip.buffer, signal(), true), 'one minute')
  await assert.rejects(mobile.transcribe(identity, toWave(pcm, 24000).buffer, signal(), true))
  clip[40] = 3
  await assert.rejects(mobile.transcribe(identity, clip.buffer, signal(), true))
  assert.equal(sent, 1)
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
