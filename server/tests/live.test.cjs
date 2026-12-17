const test = require('node:test')
const assert = require('node:assert/strict')
const { once, EventEmitter } = require('node:events')
const { WebSocket } = require('ws')
const { fromEnvironment } = require('../index.cjs')
test('short factual replies wait for a complete sentence across split stream packets', async () => {
  const { chat } = require('../sarvam.cjs')
  let writer
  const request = async (_, options) => {
    assert.equal(JSON.parse(options.body).stream, true)
    return new Response(
      new ReadableStream({
        start(c) {
          writer = c
        },
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
  }
  function delta(content) {
    const raw = Buffer.from('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n')
    writer.enqueue(raw.subarray(0, 9))
    writer.enqueue(raw.subarray(9))
  }
  let done = false
  const result = chat(
    'test',
    request,
    [{ role: 'user', content: 'What is a prism?' }],
    AbortSignal.timeout(2500),
    undefined,
    false,
    true,
  )
  result.then(() => (done = true))
  delta('A prism changes the direction of')
  await new Promise((r) => setImmediate(r))
  assert.equal(done, false)
  delta(' light.')
  delta(' It can also')
  assert.equal(await result, 'A prism changes the direction of light.')
  writer.close()
})
test('a disconnected generation stream cannot synthesize an unfinished phrase', async () => {
  const { chat } = require('../sarvam.cjs')
  const request = async () =>
    new Response('data: {"choices":[{"delta":{"content":"A prism"}}]}\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  await assert.rejects(
    chat(
      'test',
      request,
      [{ role: 'user', content: 'What is a prism?' }],
      AbortSignal.timeout(2000),
      undefined,
      false,
      true,
    ),
    /incomplete/,
  )
})
test(
  'a warmed connection is reused without a request during warmup or a cross-origin destination',
  { timeout: 3000 },
  async (t) => {
    const { Duplex } = require('node:stream')
    let connections = 0,
      writes = 0
    const pool = require('../voice-pool.cjs').voicePool((opts, accept) => {
      assert.equal(opts.protocol, 'https:')
      assert.equal(opts.servername, 'api.sarvam.ai')
      connections++
      const socket = new Duplex({
        read() {},
        write(data, encoding, done) {
          writes++
          this.push('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: keep-alive\r\n\r\nok')
          done()
        },
      })
      accept(null, socket)
    })
    t.after(() => pool.close())
    pool.warm()
    pool.warm()
    assert.equal(writes, 0)
    assert.throws(() => pool.request('https://example.org/'))
    for (let i = 0; i < 2; i++) {
      const r = await pool.request('https://api.sarvam.ai/test', { signal: AbortSignal.timeout(1300) })
      assert.equal(await r.text(), 'ok')
      await new Promise((r) => setImmediate(r))
    }
    const audio = await pool.request('https://api.sarvam.ai/text-to-speech/stream', {
      signal: AbortSignal.timeout(1300),
    })
    assert.equal(await audio.text(), 'ok')
    assert.equal(connections, 2)
    assert.equal(writes, 3)
  },
)
test('a paired session warms the connection used by fallback transcription', { timeout: 4000 }, async (t) => {
  const token = 'x'.repeat(36)
  const upstream = Object.assign(new EventEmitter(), { close() {} })
  let warmed = 0
  const requests = []
  t.mock.method(require('../voice-pool.cjs'), 'voicePool', () => ({
    warm: () => warmed++,
    close() {},
    async request(url, options) {
      requests.push([new URL(url).pathname, options.body.get('file').size])
      return Response.json({ transcript: 'test' })
    },
  }))
  const server = fromEnvironment(
    { NIBLOFT_HOSTED: '1', NIBLOFT_ACCESS_TOKEN: token, SARVAM_API_KEY: 'mock' },
    fetch,
    () => upstream,
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const host = '127.0.0.1:' + server.address().port
  const headers = { Authorization: 'Bearer ' + token }
  const ws = new WebSocket('ws://' + host + '/live?level=5&lang=en-IN', { headers })
  t.after(() => ws.terminate())
  await once(ws, 'open')
  assert.equal(warmed, 0)
  upstream.emit('message', JSON.stringify({ event: 'session.begin' }))
  await once(ws, 'message')
  assert.equal(warmed, 1)
  assert.deepEqual(requests, [])
  const result = await fetch('http://' + host + '/transcribe?level=5&language=en-IN', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'audio/mp4' },
    body: Buffer.from('0000ftyp0000'),
  })
  assert.deepEqual(await result.json(), { transcript: 'test' })
  assert.deepEqual(requests, [['/speech-to-text', 12]])
})
test('only paired calls receive their own finalized transcripts on the hosted relay', async (t) => {
  const token = 'q'.repeat(36),
    frames = []
  let upstream
  const jobs = []
  const server = fromEnvironment(
    { NIBLOFT_HOSTED: '1', NIBLOFT_ACCESS_TOKEN: token, SARVAM_API_KEY: 'mock' },
    async (url, options) => {
      const body = JSON.parse(options.body)
      jobs.push(body)
      if (url.endsWith('/chat/completions')) {
        assert.equal(body.tools, undefined)
        return Response.json({ choices: [{ message: { content: 'Water bends light.' } }] })
      }
      return new Response(new Uint8Array(6500), { headers: { 'Content-Type': 'audio/pcm' } })
    },
    (url) => {
      assert.equal(new URL(url).searchParams.get('stream_type'), 'fast')
      upstream = Object.assign(new EventEmitter(), {
        readyState: 1,
        bufferedAmount: 0,
        send: (s) => frames.push(JSON.parse(s)),
        close() {},
      })
      return upstream
    },
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const path = '/live?level=5&lang=en-IN'
  const connect = (p = path, k = token) =>
    new WebSocket('ws://127.0.0.1:' + server.address().port + p, {
      headers: { Authorization: 'Bearer ' + k },
    })
  for (const args of [
    [path, 'bad'],
    [path.replace('5', '4')],
    ['/listen?level=5&lang=en-IN'],
    [path + '&token=secret'],
  ]) {
    await assert.rejects(once(connect(...args), 'open'), /403/)
  }
  assert.equal(upstream, undefined)
  const ws = connect()
  t.after(() => ws.terminate())
  const receive = async () => JSON.parse((await once(ws, 'message'))[0].toString())
  await once(ws, 'open')
  const msg = (event, text) => upstream.emit('message', JSON.stringify({ event, text }))
  msg('session.begin')
  assert.deepEqual(await receive(), { event: 'ready', replies: true, continuations: true })
  for (let i = 1; i <= 2; i++) {
    ws.send('start ' + i)
    ws.send(Buffer.alloc(1600))
    ws.send('end')
    while (frames.length < i * 3) await new Promise((r) => setTimeout(r, 3))
    assert.deepEqual(
      frames.slice(-3).map((x) => x.event),
      ['speech_start', 'audio_input', 'speech_end'],
    )
    msg('transcript.partial', 'ignore')
    msg('transcript.final', 'Turn ' + i)
    assert.deepEqual(await receive(), { id: i, event: 'final', text: 'Turn ' + i })
  }
  assert.equal(jobs.length, 0)
  const received = []
  ws.on('message', (data) => received.push(JSON.parse(data)))
  async function turn(id, text, history = [], prefix) {
    ws.send('start ' + id)
    ws.send(Buffer.alloc(1600))
    ws.send('end ' + JSON.stringify({ who: 2, history, prefix }))
    while (frames.length < id * 3) await new Promise((r) => setTimeout(r, 3))
    msg('transcript.partial', 'Why does glass')
    msg('transcript.final', text)
    await once(ws, 'message')
  }
  await turn(3, 'Can you set a timer?')
  await turn(4, 'What is my name?', ['unpaired'])
  await turn(5, 'I am 12 years old')
  assert.equal(jobs.length, 0)
  await turn(6, 'Why does this happen?', ['How does a rainbow form?', 'Look for droplets.'])
  if (received.at(-1).event !== 'done') await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(
    received.map((m) => m.event),
    ['final', 'final', 'final', 'final', 'audio', 'done'],
  )
  assert.equal(received[3].audio, true)
  assert.equal(received[4].id, 6)
  assert.equal(received[4].reply, 'Water bends light.')
  assert.equal(Buffer.from(received[4].data, 'base64').length, 6500)
  assert.equal(jobs[0].messages[1].content, 'How does a rainbow form?')
  assert.equal(jobs[1].text, 'Water bends light.')
  await turn(7, 'send email', [], 'Why is glass clear?')
  await turn(8, '', [], 'Why is glass clear?')
  await turn(9, 'in a glass?', [], 42)
  assert.equal(jobs.length, 2)
  await turn(10, 'in a glass?', [], 'Why does water bend light')
  assert.equal(received.find((m) => m.id === 10 && m.event === 'final').text, 'in a glass?')
  assert.equal(jobs[2].messages.at(-1).content, 'Why does water bend light in a glass?')
  // A complete-looking partial can generate text but cannot send anything
  // to the phone or synthesizer until the final matches exactly.
  async function provisional(id, text) {
    ws.send('start ' + id)
    ws.send(Buffer.alloc(1600))
    ws.send('end ' + JSON.stringify({ who: 1, history: [] }))
    while (frames.length < id * 3) await new Promise((r) => setTimeout(r, 3))
    msg('transcript.partial', text)
    msg('transcript.partial', text)
    await new Promise((r) => setImmediate(r))
    assert.equal(
      received.some((m) => m.id === id),
      false,
    )
  }
  await provisional(11, 'Why does glass reflect light?')
  assert.equal(jobs.length, 5)
  msg('transcript.final', 'Stop')
  await once(ws, 'message')
  assert.equal(jobs.length, 5)
  assert.equal(received.at(-1).audio, undefined)
  await provisional(12, 'Why does water bend light?')
  assert.equal(jobs.length, 6)
  msg('transcript.final', 'Why does water bend light?')
  await once(ws, 'message')
  assert.equal(jobs.length, 7)
  assert.equal(jobs.at(-1).text, 'Water bends light.')
  await provisional(13, 'Why does water bend light?')
  msg('transcript.final', 'Why does ice float?')
  await once(ws, 'message')
  assert.equal(jobs.length, 10)
  assert.equal(jobs.at(-2).messages.at(-1).content, 'Why does ice float?')
  await provisional(14, 'Why does glass reflect light?')
  ws.send('cancel')
  await new Promise((r) => setTimeout(r, 20))
  msg('transcript.final', 'Why does glass reflect light?')
  await once(ws, 'message')
  assert.equal(jobs.length, 11)
  assert.equal(received.at(-1).audio, undefined)
  ws.send('start 2')
  await once(ws, 'close')
})
