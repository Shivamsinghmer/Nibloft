import test from 'node:test'
import assert from 'node:assert/strict'
import { liveAudio } from '../src/services/liveAudio.ts'
import { readFrames } from '../src/services/callStream.ts'
import { clockRequest } from '../src/services/deviceClock.ts'
import { callResampler, readCall, trimStart } from '../src/services/callStream.ts'
import { callCapture } from '../src/services/callCapture.ts'

test('standalone Clock reminders use real time and never set an earlier alarm for a future date', () => {
  const now = +new Date(2026, 11, 16, 21, 30, 14)
  assert.equal(clockRequest(now + 60000, now).kind, 'timer')
  assert.deepEqual(clockRequest(+new Date(2026, 11, 17, 7, 30), now), { kind: 'alarm', hour: 7, minute: 30 })
  assert.equal(clockRequest(+new Date(2026, 11, 17, 7, 30), now, false, true).kind, 'timer')
  assert.equal(clockRequest(now + 60000, now, true), undefined)
  for (const due of [NaN, now - 5, now + 200, now + 90000000]) assert.equal(clockRequest(due, now), undefined)
})
test('remove pitch delay without clipping the first consonant or quiet audio', () => {
  const samples = new Int16Array(640)
  samples[440] = 42
  samples[490] = 300
  const first = trimStart(samples)
  assert.equal(first[96], 42)
  assert.equal(first[146], 300)
  assert.equal(trimStart(samples.fill(200)).length, 640)
  assert.equal(trimStart(samples.fill(0)).length, 128)
})
test('a pending reply ignores brief and quiet noise but audible speech is interruptible in 80ms', () => {
  const starts = []
  const cap = callCapture(
    (ms) => starts.push(ms),
    () => {},
    () => assert.fail(),
  )
  const send = (count, amp, playing = false) => {
    for (let i = 0; i < count; i++) cap.push(new Int16Array(320).fill(amp), playing, true)
  }
  send(10, 1600)
  send(30, 350)
  send(12, 0)
  assert.deepEqual(starts, [])
  send(11, 1900)
  cap.reset()
  send(4, 1900, true)
  assert.deepEqual(starts, [220, 80])
})
test('detector cuts off playback on sustained speech and discards audio at privacy boundaries', () => {
  let starts = 0,
    finishes = 0,
    errors = 0
  const cap = callCapture(
    (ms) => {
      assert.equal(ms, 80)
      starts++
    },
    (_, quietMs) => {
      assert.equal(quietMs, 360)
      finishes++
    },
    () => errors++,
  )
  const send = (n, amp, playing = false) => {
    for (let i = 0; i < n; i++) cap.push(new Int16Array(320).fill(amp), playing)
  }
  send(150, 50)
  send(20, 400, true)
  send(1, 2100, true)
  send(5, 0)
  assert.equal(starts, 0)
  send(4, 1400, true)
  assert.equal(starts, 1)
  cap.reset()
  send(20, 0)
  assert.equal(finishes, 0)
  send(40, 1200)
  send(18, 0)
  assert.equal(finishes, 1)
  send(2300, 2000)
  send(40, 0)
  assert.equal(errors, 1)
  assert.equal(finishes, 1)
})
function stream() {
  let controller
  const response = new Response(
    new ReadableStream({
      start(c) {
        controller = c
      },
    }),
    { headers: { 'content-type': 'application/x-nibloft-call', 'x-audio-rate': '24000' } },
  )
  return { response, controller }
}
test('playback starts before the end of the response, despite split UTF-8 and split samples', async () => {
  const { response, controller } = stream()
  const chunks = []
  const done = readCall(
    response,
    () => true,
    async (chunk) => chunks.push(chunk.length),
  )
  const header = Buffer.from(JSON.stringify({ reply: 'नमस्ते' }) + '\n')
  controller.enqueue(header.subarray(0, 12))
  controller.enqueue(Buffer.concat([header.subarray(12), Buffer.alloc(4801)]))
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(chunks, [640, 640])
  controller.enqueue(Buffer.alloc(4799))
  controller.close()
  assert.equal(await done, 'नमस्ते')
  assert.deepEqual(chunks, [640, 640, 1600, 320])
})
test('interruption immediately blocks buffered audio and invalid framing cannot speak', async () => {
  const { response, controller } = stream()
  let chunks = 0
  controller.enqueue(Buffer.concat([Buffer.from('{"reply":"Hi."}\n'), Buffer.alloc(19200)]))
  await assert.rejects(
    readCall(
      response,
      () => chunks === 0,
      async () => {
        chunks++
      },
    ),
    /interrupted/,
  )
  assert.equal(chunks, 1)
  const bad = stream()
  bad.controller.enqueue(Buffer.from('{}\n'))
  bad.controller.close()
  await assert.rejects(
    readCall(
      bad.response,
      () => true,
      async () => assert.fail('played'),
    ),
    /reply/,
  )
})

test('call conversion preserves speech and rejects frequencies above the speaker bandwidth', () => {
  const tone = (hz) =>
    Int16Array.from({ length: 24000 }, (_, i) => 12000 * Math.sin((Math.PI * 2 * i * hz) / 24000))
  const rms = (samples) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
  const speech = rms(callResampler()(tone(1600)).subarray(80))
  assert.ok(speech > 8300 && speech < 8600)
  assert.ok(rms(callResampler()(tone(9400)).subarray(80)) < speech / 100)
})
test('uneven transport reads and split samples give identical audio to a continuous reply', async () => {
  const raw = Int16Array.from(
    { length: 24000 },
    (_, i) => 14000 * Math.sin(i * 0.7) + 4000 * Math.cos(i * 1.6),
  )
  const wire = Buffer.concat([Buffer.from('{"reply":"Hi!"}\n'), Buffer.from(raw.buffer)])
  const { controller, response } = stream()
  const PCM = []
  const task = readCall(
    response,
    () => true,
    async (block) => PCM.push(...block),
  )
  let cursor = 0
  for (const size of [1, 7, 94, 1819, 511, 7905, 12011, 173, 9413, 882, 30000]) {
    controller.enqueue(wire.subarray(cursor, cursor + size))
    cursor += size
  }
  controller.close()
  await task
  assert.deepEqual(Int16Array.from(PCM), callResampler()(raw))
})

test('socket and HTTP preserve studio selection so the phone never shifts a finished voice twice', async () => {
  for (const studio of [true, false]) {
    const frame = Buffer.alloc(6000, 11)
    const line = { reply: 'One small step.', studio }
    const signal = liveAudio(1)
    signal.accept({ event: 'audio', ...line, data: frame.toString('base64') })
    signal.accept({ event: 'done' })
    const flags = []
    const push = async (samples, direct) => {
      flags.push(direct)
    }
    assert.equal(await readFrames(signal, () => true, push), line.reply)
    assert.deepEqual(flags, [studio, studio, studio])
    const { response, controller } = stream()
    controller.enqueue(Buffer.concat([Buffer.from(JSON.stringify(line) + '\n'), frame]))
    controller.close()
    flags.length = 0
    assert.equal(await readCall(response, () => true, push), line.reply)
    assert.deepEqual(flags, [studio, studio, studio])
  }
})
