'use strict'

// One performance direction per voice. Only these trusted strings can add
// a synthesis cue. The reply displayed in the app is never rewritten.
const cast = {
  zippy: { cue: 'bouncy cartoon spark, crisp and unhurried', rate: 1.035, lift: 0.095, glide: 28 },
  folio: {
    cue: 'quirky animated storyteller, theatrical rounded vowels',
    rate: 1.14,
    lift: -0.085,
    glide: 54,
  },
  inky: { cue: 'gentle little cartoon moon spirit, soft melodic glides', rate: 1.13, lift: 0.065, glide: 96 },
  lumi: { cue: 'tiny animated fairy, lilting and airy', rate: 1.04, lift: 0.1, glide: 67 },
  dash: { cue: 'scrappy cartoon dragon, punchy boyish delivery', rate: 0.92, lift: 0.075, glide: 25 },
}

function performanceText(name, line) {
  const text = line.replace(/[<>\[\]]/g, '').trim()
  if (!text) return ''
  const cue = '[' + cast[name].cue + '] '
  return cue.length + text.length <= 3000 ? cue + text : text
}

// 24 kHz mono PCM. Fractional-delay low-pass kernels prevent high consonants
// folding down into speech when a character's voice rises. Keep the same
// waveform cursor across packets, with no repeated grains or fixed vibrato.
const radius = 12
const phases = 128
const kernels = Array.from({ length: phases }, (_, phase) => {
  const weights = Float64Array.from({ length: radius * 2 }, (_, i) => {
    const x = i - radius + 1 - phase / phases
    const sinc = x === 0 ? 0.78 : Math.sin(0.78 * Math.PI * x) / (Math.PI * x)
    return sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / radius))
  })
  const sum = weights.reduce((a, b) => a + b, 0)
  return weights.map((x) => x / sum)
})

function cartoonVoice(name) {
  const { rate, lift, glide } = cast[name]
  const history = new Int16Array(32)
  const follow = 1 - Math.exp(-1 / (24 * glide))
  let head = 0,
    cursor = 0,
    envelope = 0,
    accent = 0,
    low = -1

  // No packet-sized lookahead. Wait for just twelve samples (0.5 ms).
  return function transform(bytes, final = false) {
    const count = (bytes.length + (low >= 0 ? 1 : 0)) >> 1
    const out = Buffer.allocUnsafe(2 * Math.ceil((count + radius + 1) / 0.85))
    let written = 0
    function feed(sample) {
      history[head & 31] = sample
      while (Math.floor(cursor) + radius <= head) {
        const base = Math.floor(cursor)
        const kernel = kernels[Math.floor((cursor - base) * phases)]
        let value = 0
        for (let i = 0; i < kernel.length; i++) {
          value += kernel[i] * history[(base - radius + 1 + i) & 31]
        }
        // Let each syllable drive its own pitch contour. The slower envelope
        // on Inky rounds off accents while Zippy reacts to each attack.
        envelope += (Math.abs(value) - envelope) / 240
        accent += (envelope / (envelope + 1600) - accent) * follow
        cursor += rate + lift * accent
        const sampleOut = Math.max(-32767, Math.min(32767, Math.round(value * 0.94)))
        out.writeInt16LE(sampleOut, written)
        written += 2
      }
      head++
    }
    let i = 0
    if (low >= 0 && bytes.length) {
      feed(((low | (bytes[i++] << 8)) << 16) >> 16)
      low = -1
    }
    for (; i + 1 < bytes.length; i += 2) feed(((bytes[i] | (bytes[i + 1] << 8)) << 16) >> 16)
    if (i < bytes.length) low = bytes[i]
    if (final) {
      if (low >= 0) throw Error('truncated')
      for (let j = 0; j < radius; j++) feed(0)
    }
    return out.subarray(0, written)
  }
}

module.exports = { cartoonVoice, performanceText }
