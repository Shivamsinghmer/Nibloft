import { unsafeReply } from '../../supabase/functions/_shared/guardrails.ts'

// The pitch shifter begins with a delay line of zeros. Keep six milliseconds
// before the first sample with energy, including quiet consonants. Only trim
// the first 40 ms block; never change playback speed or an internal pause.
export function trimStart(block: Int16Array) {
  const start = block.findIndex((s) => Math.abs(s) > 32)
  const trim = Math.max(0, Math.min(512, (start === -1 ? block.length : start) - 96))
  return block.subarray(trim)
}

// Convert 24 kHz speech to the Android call mix at 16 kHz. Filter before
// decimation so sibilants don't fold back as a metallic buzz after pitch
// lifting. The two phases are spaced by 1.5 source samples.
const taps = 24
const phases = [0, 0.5].map((fraction) => {
  const weights = Float64Array.from({ length: taps }, (_, i) => {
    const t = i - 12 + fraction
    const cutoff = 6500 / 12000
    const sinc = t === 0 ? cutoff : Math.sin(Math.PI * t * cutoff) / (Math.PI * t)
    return sinc * (0.5 + 0.5 * Math.cos((Math.PI * t) / 12))
  })
  const sum = weights.reduce((a, b) => a + b, 0)
  return weights.map((w) => w / sum)
})

// Keep filter history across every transport boundary. A stream passes
// complete groups of three samples except for the very last block.
export function callResampler() {
  const history = new Int16Array(32)
  let cursor = 0
  return (raw: Int16Array) => {
    const out = new Int16Array(Math.floor((raw.length * 2) / 3))
    let j = 0
    for (let i = 0; i < raw.length; i++) {
      history[cursor & 31] = raw[i]
      const phase = i % 3
      if (phase < 2 && j < out.length) {
        const weights = phases[phase]
        let value = 0
        for (let k = 0; k < taps; k++) value += weights[k] * history[(cursor - k) & 31]
        out[j++] = Math.max(-32768, Math.min(32767, Math.round(value)))
      }
      cursor++
    }
    return out
  }
}

// One UTF-8 JSON line followed by 24 kHz linear PCM. A network read may
// split even one sample. Process 100 ms at a time to bound JS work.
export async function readCall(
  response: Response,
  valid: () => boolean,
  play: (chunk: Int16Array, studio: boolean) => Promise<void>,
) {
  if (
    response.headers.get('content-type') !== 'application/x-nibloft-call' ||
    response.headers.get('x-audio-rate') !== '24000' ||
    !response.body
  )
    throw Error('voice')
  return readFrames(response.body.getReader(), valid, play)
}

// HTTP and the live socket share validation, sample conversion and framing.
export async function readFrames(
  reader: { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> },
  valid: () => boolean,
  play: (chunk: Int16Array, studio: boolean) => Promise<void>,
) {
  let pending: Uint8Array = new Uint8Array(0),
    reply = '',
    bytes = 0
  const convert = callResampler()
  let studio = false
  let initial = 2
  async function emit(block: Uint8Array) {
    const raw = new Int16Array(block.buffer, block.byteOffset, block.length / 2)
    await play(convert(raw), studio)
  }
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (!valid()) throw Error('interrupted')
      if (done) break
      if (!value) throw Error('empty frame')
      bytes += value.length
      if (bytes > 1152000) throw Error('too long')
      const data = new Uint8Array(pending.length + value.length)
      data.set(pending)
      data.set(value, pending.length)
      pending = data
      if (!reply) {
        const at = pending.indexOf(10)
        if (at > 16000 || (at < 0 && pending.length > 16000)) throw Error('header')
        if (at < 0) continue
        const header = JSON.parse(new TextDecoder().decode(pending.subarray(0, at)))
        const line = header.reply
        studio = header.studio === true
        if (typeof line !== 'string' || !line.trim() || line.length > 3000 || unsafeReply(line))
          throw Error('reply')
        reply = line
        pending = pending.slice(at + 1)
        bytes = pending.length
      }
      // Two short blocks start the speaker, then switch to 100 ms blocks.
      while (pending.length >= (initial ? 1920 : 4800)) {
        const length = initial ? 1920 : 4800
        if (initial) initial--
        if (!valid()) throw Error('interrupted')
        await emit(pending.subarray(0, length))
        pending = pending.subarray(length)
      }
    }
    if (!reply || bytes < 4800 || pending.length % 2) throw Error('truncated')
    if (pending.length >= 6) await emit(pending)
    return reply
  } finally {
    await reader.cancel().catch(() => {})
  }
}
