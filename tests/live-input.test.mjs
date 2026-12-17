import { test } from 'node:test'
import assert from 'node:assert/strict'
import { liveInput } from '../src/services/liveInput.ts'
import { readFrames } from '../src/services/callStream.ts'
import { callCapture, shortTurn } from '../src/services/callCapture.ts'

test('fast local lines cannot swallow a follow-up or request', () => {
  assert.equal(shortTurn('Hello, Folio!', true), 'hello')
  assert.equal(shortTurn('Hello!', false), undefined)
  assert.equal(shortTurn('Can you hear me?', false), 'check')
  assert.equal(shortTurn('धन्यवाद।', false), 'thanks')
  for (const turn of ['Hello, tell me a story', 'Thank you, set a timer', 'Thanks but I need help'])
    assert.equal(shortTurn(turn, true), undefined)
})

function setup(t, context) {
  const sent = []
  const wire = { readyState: 1, send: (data) => sent.push(data), close() {} }
  const input = liveInput(() => wire, context)
  t.after(input.close)
  const receive = (id, text, event = 'final') => wire.onmessage({ data: JSON.stringify({ id, text, event }) })
  const ready = () => receive(0, '', 'ready')
  return { input, sent, ready, wire, receive }
}
test('the live relay must support the full question before it can answer a continuation', async (t) => {
  for (const continuations of [false, true]) {
    const context = { who: 0, history: [], prefix: 'Why do leaves' }
    const { input, wire, sent, receive } = setup(t, () => context)
    wire.onmessage({ data: JSON.stringify({ event: 'ready', replies: true, continuations }) })
    input.begin()
    input.write(new Int16Array(1600))
    const final = input.finish()
    assert.equal(sent.at(-1), continuations ? 'end ' + JSON.stringify(context) : 'end')
    receive(1, 'look green?')
    assert.equal(await final, 'look green?')
  }
})
test('socket audio waits for acceptance, drops stale turns and cancels on a new utterance', async (t) => {
  const { input, wire, sent } = setup(t, () => ({ who: 1, history: [] }))
  const event = (msg) => wire.onmessage({ data: JSON.stringify(msg) })
  event({ event: 'ready', replies: true })
  async function turn(id) {
    input.begin()
    input.write(new Int16Array(1600))
    const final = input.finish()
    assert.equal(sent.at(-1), 'end {"who":1,"history":[]}')
    event({ event: 'final', id, text: 'Why?', audio: true })
    assert.equal(await final, 'Why?')
    return input.audio()
  }
  const prior = await turn(1)
  const abandoned = prior.read()
  const next = await turn(2)
  await assert.rejects(abandoned, /unavailable/)
  const packet = { event: 'audio', data: Buffer.alloc(6500).toString('base64') }
  event({ ...packet, id: 1, reply: 'Ignore this.' })
  event({ ...packet, id: 2, reply: 'Rain scatters light.' })
  event({ event: 'done', id: 2 })
  const played = []
  assert.equal(
    await readFrames(
      next,
      () => true,
      async (chunk) => played.push(chunk.length),
    ),
    'Rain scatters light.',
  )
  assert.ok(played.length >= 2)
  const interrupted = await turn(3)
  wire.onclose()
  await assert.rejects(interrupted.read(), /unavailable/)
})
test('voice streams during speech and a short hesitation supersedes the earlier result', async (t) => {
  const { input, sent, receive, ready } = setup(t)
  ready()
  const accepted = []
  const capture = callCapture(
    input.begin,
    () => accepted.push(input.finish()),
    () => assert.fail(),
    input.write,
    input,
  )
  const speak = (amp, frames) => {
    for (let i = 0; i < frames; i++) capture.push(new Int16Array(320).fill(amp), false)
  }
  speak(1400, 20)
  assert.equal(sent[0], 'start 1')
  assert.equal(sent.length, 21)
  speak(0, 5)
  assert.equal(sent.at(-1), 'end')
  receive(1, 'Remind me to run')
  assert.equal(accepted.length, 0)
  speak(1300, 20)
  assert.deepEqual(
    sent.filter((x) => typeof x === 'string'),
    ['start 1', 'end', 'start 2'],
  )
  speak(0, 14)
  receive(1, 'stale')
  receive(2, 'Remind me to run tomorrow')
  assert.deepEqual(await Promise.all(accepted), ['Remind me to run tomorrow'])
})
test('a cancelled turn never replays queued private audio or takes over a later turn', async (t) => {
  const { input, sent, receive, ready } = setup(t)
  input.begin()
  input.write(new Int16Array(960).fill(42))
  const first = input.finish()
  input.cancel()
  ready()
  assert.deepEqual(sent, [])
  assert.equal(await first, undefined)
  input.begin()
  input.write(new Int16Array(12800))
  const current = input.finish()
  receive(1, 'stale')
  receive(2, 'blocked', 'blocked')
  assert.equal(await current, '')
  assert.equal(input.blocked(), true)
  assert.deepEqual(
    sent.map((c) => (typeof c === 'string' ? c : c.byteLength)),
    ['start 2', 12800, 12800, 'end'],
  )
})
test('a pause-heavy question still overlaps recognition and only the complete turn reaches the caller', async (t) => {
  const { input, sent, receive, ready } = setup(t)
  ready()
  const completed = []
  const capture = callCapture(
    input.begin,
    () => completed.push(input.finish()),
    () => assert.fail(),
    input.write,
    input,
  )
  const frames = (amplitude, n) => {
    for (let i = 0; i < n; i++) capture.push(new Int16Array(320).fill(amplitude), false)
  }
  for (let i = 1; i <= 4; i++) {
    frames(1900, 9)
    frames(0, 7)
    assert.equal(sent.at(-1), 'end')
    receive(i, i === 4 ? 'Why do birds fly?' : 'Why')
    assert.equal(completed.length, 0)
  }
  frames(0, 6)
  assert.deepEqual(await Promise.all(completed), ['Why do birds fly?'])
})
test('a 460 ms pause discards early audio and preserves both halves of a question', async (t) => {
  const { input, wire, sent, receive } = setup(t, () => ({ who: 1, history: [] }))
  const event = (msg) => wire.onmessage({ data: JSON.stringify(msg) })
  event({ event: 'ready', replies: true })
  const accepted = []
  const capture = callCapture(
    input.begin,
    () => accepted.push(input.finish()),
    () => assert.fail(),
    input.write,
    input,
  )
  const frames = (value, n) => {
    for (let i = 0; i < n; i++) capture.push(new Int16Array(320).fill(value), false)
  }
  frames(1900, 15)
  frames(0, 6)
  event({ event: 'final', id: 1, text: 'Tell me about.', audio: true })
  frames(0, 17)
  assert.equal(accepted.length, 0)
  frames(1900, 15)
  assert.equal(input.audio(), undefined)
  assert.ok(sent.includes('cancel'))
  frames(0, 6)
  receive(2, 'Tell me about the planet Jupiter.')
  frames(0, 22)
  assert.deepEqual(await Promise.all(accepted), ['Tell me about the planet Jupiter.'])
})
test('a dropped socket yields the turn to the clip fallback without waiting for a retry', async (t) => {
  const { input, wire, ready } = setup(t)
  ready()
  input.begin()
  input.write(new Int16Array(1440))
  const waiting = input.finish()
  wire.onclose()
  assert.equal(await waiting, undefined)
})
