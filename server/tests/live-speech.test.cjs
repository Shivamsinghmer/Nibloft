const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { liveSpeech } = require('../live-speech.cjs')
const { liveReplies } = require('../live-reply.cjs')

function setup(t) {
  const connections = []
  const synthesis = liveSpeech('test', (url, opts) => {
    assert.equal(new URL(url).searchParams.get('send_completion_event'), 'true')
    assert.equal(opts.headers['api-subscription-key'], 'test')
    const ws = Object.assign(new EventEmitter(), {
      readyState: 1,
      sent: [],
      send(frame) {
        this.sent.push(JSON.parse(frame))
      },
      terminate() {
        this.readyState = 3
      },
      audio(length) {
        this.emit(
          'message',
          JSON.stringify({ type: 'audio', data: { audio: Buffer.alloc(length, 15).toString('base64') } }),
        )
      },
      finish() {
        this.emit('message', JSON.stringify({ type: 'event', data: { event_type: 'final' } }))
      },
    })
    connections.push(ws)
    return ws
  })
  t.after(() => synthesis.close())
  synthesis.warm()
  return { connections, synthesis }
}
const input = { language: 'en-IN', who: 2, text: 'Water bends light.' }
test('socket and HTTP speak headings as words without rewriting the visible answer', async (t) => {
  const { synthesis, connections } = setup(t)
  const line = { ...input, text: 'STEP 1: Read the PDF step-by-step.' }
  const expected = 'step 1: Read the PDF step by step.'
  const controller = new AbortController()
  const stream = synthesis.stream(line, controller.signal)
  assert.equal(connections[0].sent[1].data.text, expected)
  await stream.cancel()
  const { speechBody } = require('../voice.cjs')
  const request = async (_, init) => {
    assert.equal(JSON.parse(init.body).text, expected)
    return new Response(new Uint8Array(4), { headers: { 'content-type': 'audio/pcm' } })
  }
  for (const live of [true, false]) await speechBody(line, 'test', request, controller.signal, live)
  assert.equal(line.text, 'STEP 1: Read the PDF step-by-step.')
})
test('an individual call reuses speech only after final and preserves mascot settings', async (t) => {
  const { synthesis, connections } = setup(t)
  const ws = connections[0]
  assert.deepEqual(ws.sent, [])
  const first = new AbortController()
  const reader = synthesis.stream(input, first.signal).getReader()
  assert.deepEqual(
    ws.sent.map((m) => m.type),
    ['config', 'text', 'flush'],
  )
  assert.equal(ws.sent[0].data.output_audio_codec, 'linear16')
  assert.equal(ws.sent[0].data.speech_sample_rate, 24000)
  assert.equal(ws.sent[0].data.speaker, 'ishita_enhi_companion')
  ws.audio(10000)
  assert.equal((await reader.read()).value.length, 10000)
  ws.finish()
  assert.equal((await reader.read()).done, true)
  first.abort()
  synthesis.warm()
  const second = synthesis.stream({ ...input, who: 1 }, new AbortController().signal).getReader()
  assert.equal(connections.length, 1)
  assert.equal(ws.sent[3].data.speaker, 'shubh_enhi_companion')
  ws.audio(6400)
  ws.finish()
  assert.equal((await second.read()).value.length, 6400)
  assert.equal((await second.read()).done, true)
  synthesis.close()
  assert.equal(ws.readyState, 3)
})
test('trim long initial quiet padding only, preserving soft onsets, internal pauses and the sample rate', async (t) => {
  const { synthesis, connections } = setup(t)
  const ws = connections[0]
  const packet = (pcm) =>
    ws.emit('message', JSON.stringify({ type: 'audio', data: { audio: pcm.toString('base64') } }))
  const reader = synthesis.stream(input, new AbortController().signal).getReader()
  const samples = Buffer.alloc(20158)
  samples.writeInt16LE(-95, 0)
  samples.writeInt16LE(12, 4800)
  samples.fill(70, 5850)
  packet(samples)
  packet(samples)
  ws.finish()
  assert.deepEqual((await reader.read()).value, samples.subarray(4800 - 12 * 48))
  assert.deepEqual((await reader.read()).value, samples)
  assert.equal((await reader.read()).done, true)
  const immediate = synthesis.stream(input, new AbortController().signal).getReader()
  samples.writeInt16LE(1024, 0)
  packet(samples)
  ws.finish()
  assert.deepEqual((await immediate.read()).value, samples)
})
test('interruption closes only that call and ignores late audio from the previous socket', async (t) => {
  const { synthesis, connections } = setup(t)
  const prior = new AbortController()
  const pending = synthesis.stream(input, prior.signal).getReader().read()
  prior.abort()
  await assert.rejects(pending, /interrupted/)
  synthesis.warm()
  const next = synthesis.stream(input, new AbortController().signal).getReader()
  connections[0].audio(9000)
  connections[0].finish()
  connections[1].audio(6000)
  connections[1].finish()
  assert.equal((await next.read()).value.length, 6000)
  assert.equal((await next.read()).done, true)
})
test('fall back once before audio, never replay after the first playable packet', async (t) => {
  for (const early of [true, false]) {
    const { synthesis, connections } = setup(t)
    const packets = []
    let fallback = 0
    const prepare = liveReplies(
      'test',
      async (url) => {
        if (url.endsWith('/completions'))
          return Response.json({ choices: [{ message: { content: input.text } }] })
        fallback++
        return new Response(Buffer.alloc(10000), { headers: { 'content-type': 'audio/pcm' } })
      },
      () => () => {},
    )
    const run = prepare(
      { ...input, history: [], level: 5, synthesis },
      'Why does light bend?',
      AbortSignal.timeout(2000),
      (p) => packets.push(p),
    )
    const done = run()
    await new Promise((resolve) => setImmediate(resolve))
    const ws = connections[0]
    assert.equal(ws.sent.length, 3)
    if (!early) {
      ws.audio(10000)
      await new Promise((resolve) => setImmediate(resolve))
    }
    ws.emit('error', Error('disconnected'))
    await done
    assert.equal(fallback, early ? 1 : 0)
    assert.equal(packets.at(-1).event, early ? 'done' : 'unavailable')
    assert.equal(Buffer.from(packets[0].data, 'base64').length, 3840)
    assert.equal(packets.filter((p) => p.reply).length, 1)
    assert.equal(
      packets.filter((p) => p.data).reduce((n, p) => n + Buffer.from(p.data, 'base64').length, 0),
      10000,
    )
  }
})
