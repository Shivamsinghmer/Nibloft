'use strict'
const test = require('node:test'),
  assert = require('node:assert/strict')
const { once, EventEmitter } = require('node:events')
const WebSocket = require('ws'),
  makeServer = require('../index.cjs')
async function serve(t, opts = {}) {
  const calls = [],
    sent = [],
    streams = []
  const fake = new EventEmitter()
  fake.readyState = 1
  fake.close = () => {
    fake.readyState = 3
  }
  fake.send = (data) => {
    const msg = JSON.parse(data)
    sent.push(msg)
    if (msg.event === 'audio_input')
      fake.emit('message', JSON.stringify({ event: 'transcript.partial', text: 'My' }))
    if (msg.event === 'speech_end')
      fake.emit(
        'message',
        JSON.stringify({ event: 'transcript.final', text: 'My day went well', language: opts.detected }),
      )
  }
  const app = makeServer(
    opts.key ?? 'testing-only',
    async (url, o) => {
      calls.push({ url, body: JSON.parse(o.body) })
      if (opts.error) return new Response('testing-only', { status: 401 })
      if (url.endsWith('/chat/completions'))
        return Response.json({ choices: [{ message: { content: 'Tell me more.' } }] })
      const stream = new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(Uint8Array.of(1, 0, 2))
          ctrl.enqueue(Uint8Array.of(0, 3, 0))
          ctrl.close()
        },
      })
      return new Response(stream, { headers: { 'Content-Type': 'audio/pcm' } })
    },
    (url, o) => {
      streams.push(new URL(url))
      assert.ok(url.startsWith('wss://api.sarvam.ai/speech-to-text-realtime/ws?'))
      assert.equal(o.headers['api-subscription-key'], opts.sttKey || 'testing-only')
      setImmediate(() => fake.emit('message', JSON.stringify({ event: 'session.begin' })))
      return fake
    },
    '',
    opts.sttKey,
  )
  await new Promise((ok) => app.listen(0, '127.0.0.1', ok))
  const origin = 'http://127.0.0.1:' + app.address().port
  t.after(() => new Promise((ok) => app.close(ok)))
  const post = (path, data, from = origin) =>
    fetch(origin + path, {
      method: 'POST',
      headers: { origin: from, 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
  const connect = (level = 5, from = origin, language = 'auto') =>
    new WebSocket(origin.replace('http', 'ws') + '/listen?level=' + level + '&lang=' + language, {
      origin: from,
    })
  return { connect, post, calls, sent, origin, streams }
}
test('live partial, final, chat and streamed PCM form a complete simulated turn', async (t) => {
  const { connect, post, calls, sent } = await serve(t, { sttKey: 'streaming-test' })
  const ws = connect(),
    events = []
  ws.on('message', (b) => {
    const e = JSON.parse(b)
    events.push(e)
    if (e.event === 'ready') {
      ws.send(Buffer.alloc(3200))
      ws.send('finish')
    }
  })
  await once(ws, 'close')
  assert.deepEqual(
    events.map((e) => e.event),
    ['ready', 'partial', 'final'],
  )
  assert.deepEqual(
    sent.map((e) => e.event),
    ['speech_start', 'audio_input', 'speech_end', 'end'],
  )
  const chat = await post('/chat', {
    text: events.at(-1).text,
    level: 5,
    who: 1,
    history: [],
    language: 'en-IN',
  })
  const { reply } = await chat.json()
  assert.equal(reply, 'Tell me more.')
  for (const who of [0, 1, 2]) {
    const response = await post('/speak', { level: 5, text: reply, language: 'en-IN', who })
    assert.equal(response.status, 200)
    if (who === 2) assert.equal(calls.at(-1).body.pace, 1)
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 0, 2, 0, 3, 0])
  }
  assert.equal(new Set(calls.slice(1).map((c) => c.body.speaker)).size, 3)
  assert.equal(calls[1].body.speech_sample_rate, 24000)
  assert.equal(calls[1].body.output_audio_codec, 'linear16')
})
test('origin, stage, language and text checks before contacting provider', async (t) => {
  const { connect, post, calls } = await serve(t)
  const req = { level: 5, who: 0, language: 'hi-IN', text: 'नमस्ते' }
  for (const invalid of [
    { level: 4 },
    { who: 3 },
    { text: '' },
    { text: 'a'.repeat(3001) },
    { language: 'bad' },
  ])
    assert.equal((await post('/speak', { ...req, ...invalid })).status, 400)
  assert.equal((await post('/speak', req, 'https://example.org')).status, 403)
  for (const ws of [connect(4), connect(7, 'https://example.org')])
    await new Promise((done) =>
      ws.on('error', (e) => {
        assert.match(e.message, /403/)
        done()
      }),
    )
  assert.equal(calls.length, 0)
})
test('no key keeps voice disabled, upstream failure does not echo credentials', async (t) => {
  const off = await serve(t, { key: '' })
  const html = await (await fetch(off.origin + '/health')).text()
  assert.equal(JSON.parse(html).regional, false)
  assert.equal((await off.post('/speak', {})).status, 404)
  const on = await serve(t, { error: true })
  const error = await on.post('/speak', { level: 6, who: 2, language: 'hi-IN', text: 'नमस्ते' })
  assert.equal(error.status, 502)
  assert.equal(await error.text(), '{}')
})
const languageList = require('../../src/data/languages.json')
test('chat prompts and PCM voices cover every language and preserve all three mascot styles', async (t) => {
  const { post, calls } = await serve(t)
  for (const [code, name, , script] of languageList.filter((row) => !row[5])) {
    const payload = { level: 5, who: 1, language: code, text: 'Hello there', history: [] }
    const r = await post('/chat', payload)
    assert.equal(r.status, 200)
    const system = calls.at(-1).body.messages[0].content
    assert.match(system, /Folio/)
    if (code === 'auto') {
      assert.match(system, /latest message/)
      continue
    }
    assert(system.includes(name) && system.includes(script))
    const outputs = []
    for (let who = 0; who < 3; who++) {
      const res = await post('/speak', { ...payload, who })
      assert.equal(res.status, 200)
      await res.arrayBuffer()
      const body = calls.at(-1).body
      assert.equal(body.language_code, code === 'hinglish' ? 'hi-IN' : code)
      outputs.push(body)
    }
    for (const k of ['speaker', 'pace', 'pitch']) assert.equal(new Set(outputs.map((o) => o[k])).size, 3)
  }
  const n = calls.length
  for (const language of ['unknown', 'hi-IN&mode=translate', true, {}, '__proto__']) {
    assert.equal((await post('/chat', { level: 5, who: 1, language, text: 'ok', history: [] })).status, 400)
  }
  assert.equal(calls.length, n)
})
test('Saaras streaming uses native language codes and code-mixed transcription for Hinglish', async (t) => {
  for (const [code] of languageList.filter((row) => !row[5])) {
    const { connect, origin, streams } = await serve(t, { detected: code === 'auto' ? 'or-IN' : undefined })
    const ws = connect(5, origin, code),
      messages = []
    ws.on('message', (b) => {
      const msg = JSON.parse(b)
      messages.push(msg)
      if (msg.event === 'ready') ws.send('finish')
    })
    await once(ws, 'close')
    assert.equal(messages.at(-1).event, 'final')
    if (code === 'auto') assert.equal(messages.at(-1).language, 'od-IN')
    assert.equal(streams[0].searchParams.get('mode'), code === 'hinglish' ? 'codemix' : 'transcribe')
    assert.equal(
      streams[0].searchParams.get('language_code'),
      code === 'od-IN' ? 'or-IN' : code === 'hinglish' ? 'hi-IN' : code,
    )
  }
  const { connect, origin } = await serve(t)
  await new Promise((done) =>
    connect(5, origin, 'hi-IN&mode=translate').on('error', (e) => {
      assert.match(e.message, /403/)
      done()
    }),
  )
})
test('international selections never silently fall back to Sarvam', async (t) => {
  const { calls, post } = await serve(t)
  for (const path of ['/chat', '/speak']) {
    const r = await post(path, { level: 5, who: 2, text: 'Hola', language: 'es-ES', history: [] })
    assert.equal(r.status, 503)
  }
  assert.equal(calls.length, 0)
})
test(
  'international chat, voice and microphone use the selected provider for adults',
  { timeout: 10000 },
  async (t) => {
    const prompts = [],
      voices = [],
      audio = []
    const server = makeServer(
      'regional-test',
      async (url, opts) => {
        assert.equal(url, 'https://api.openai.com/v1/responses')
        assert.equal(opts.headers.Authorization, 'Bearer international-test')
        const body = JSON.parse(opts.body)
        assert.equal(body.store, false)
        prompts.push(body.instructions)
        return Response.json({
          output: [{ type: 'message', content: [{ type: 'output_text', text: '¡Hola!' }] }],
        })
      },
      (url, opts) => {
        assert.equal(new URL(url).host, 'api.openai.com')
        assert.equal(opts.headers.Authorization, 'Bearer international-test')
        const socket = new EventEmitter()
        const emit = (event) => socket.emit('message', JSON.stringify(event))
        socket.readyState = 1
        socket.close = () => {
          socket.readyState = 3
        }
        socket.send = (raw) => {
          const m = JSON.parse(raw)
          if (m.type === 'session.update') {
            assert.equal(m.session.audio.input.format.rate, 24000)
            emit({ type: 'session.updated' })
          } else if (m.type === 'input_audio_buffer.append') {
            audio.push(Buffer.from(m.audio, 'base64').length)
            emit({ type: 'conversation.item.input_audio_transcription.delta', delta: 'مر' })
          } else if (m.type === 'input_audio_buffer.commit') {
            emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'مرحبا' })
          } else if (m.type === 'response.create') {
            voices.push(m.response.audio.output.voice)
            emit({ type: 'response.output_audio.delta', delta: 'AQIDBA==' })
            emit({ type: 'response.done', response: { status: 'completed' } })
          }
        }
        setImmediate(() => socket.emit('open'))
        return socket
      },
      'international-test',
    )
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => server.close())
    const origin = 'http://127.0.0.1:' + server.address().port
    const send = (path, data) =>
      fetch(origin + path, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ level: 5, who: 0, language: 'es-ES', history: [], text: 'Hola', ...data }),
      })
    const html = await (await fetch(origin + '/health')).text()
    assert.equal(JSON.parse(html).international, true)
    assert.doesNotMatch(html, /international-test|regional-test/)
    for (const path of ['/chat', '/speak']) assert.equal((await send(path, { level: 4 })).status, 400)
    const international = languageList.filter((row) => row[5] === 'world')
    assert.equal(international.length, 24)
    for (const [language, name, , , lines] of international) {
      assert.equal(lines.length, 8)
      for (const n of [0, 4]) assert.equal(new Set(lines.slice(n + 1, n + 4)).size, 3)
      const response = await send('/chat', { language, text: lines[0] })
      assert.deepEqual(await response.json(), { reply: '¡Hola!' })
      assert(prompts.at(-1).includes('Reply in ' + name))
    }
    for (const who of [0, 1, 2]) {
      const r = await send('/speak', { who })
      assert.equal(r.headers.get('x-audio-rate'), '24000')
      assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3, 4])
    }
    assert.deepEqual(voices, ['coral', 'cedar', 'marin'])
    const ws = new WebSocket(origin.replace('http', 'ws') + '/listen?level=5&lang=ar-SA', { origin })
    const events = []
    ws.on('message', (raw) => {
      const m = JSON.parse(raw)
      events.push(m)
      if (m.event === 'ready') {
        ws.send(Buffer.alloc(3200))
        ws.send('finish')
      }
    })
    await once(ws, 'close')
    assert.deepEqual(audio, [4800])
    assert.deepEqual(
      events.map((e) => e.event),
      ['ready', 'partial', 'final'],
    )
    assert.equal(events.at(-1).text, 'مرحبا')
  },
)
