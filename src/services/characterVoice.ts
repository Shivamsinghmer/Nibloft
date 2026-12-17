// Shift only the companion's output. The two read heads run faster than real
// time and crossfade at similar waveforms, keeping every network frame intact.
const characters = [
  // Keep playback at 1x. Zippy is bright, Folio round, Inky soft and airy.
  { semitones: 7.5, brightness: 0.19, echo: 0, delay: 0 },
  { semitones: 6.5, brightness: -0.08, echo: 0.05, delay: 0.019 },
  { semitones: 5.75, brightness: 0.05, echo: 0.1, delay: 0.043 },
]
export function characterVoice(who: number, rate: number) {
  const profile = characters[who]
  if (!profile || ![16000, 24000].includes(rate)) throw Error('Unsupported voice')
  const step = 2 ** (profile.semitones / 12)
  const ms = rate / 1000
  const mask = 4095
  const input = new Int16Array(mask + 1)
  const echo = new Float32Array(mask + 1)
  const lag = Math.round(profile.delay * rate)
  let head = 0
  let read = -32 * ms
  let next = 0
  const fade = 6 * ms
  let remaining = 0
  let previous = 0
  function sample(pos: number) {
    const i = Math.floor(pos)
    return input[i & mask] + (pos - i) * (input[(i + 1) & mask] - input[i & mask])
  }
  // Look back roughly one syllable fragment. Matching peaks avoids the
  // periodic flutter that a fixed loop produces on sustained vowels.
  function match() {
    const reference = Math.floor(read)
    let best = 24 * ms,
      cost = Infinity
    for (let offset = 18 * ms; offset <= 34 * ms; offset += 2) {
      let sum = 0
      for (let k = -ms; k < 5 * ms; k += 4) {
        const diff = input[(reference + k) & mask] - input[(reference + k - offset) & mask]
        sum += diff * diff
        if (sum >= cost) break
      }
      if (sum < cost) {
        cost = sum
        best = offset
      }
    }
    return read - best
  }
  return (pcm: Int16Array) => {
    for (let n = 0; n < pcm.length; n++) {
      input[head & mask] = pcm[n]
      if (!remaining && head - read <= 7 * ms) {
        next = match()
        remaining = fade
      }
      let value = sample(read)
      read += step
      if (remaining) {
        value += (sample(next) - value) * (1 - remaining / fade)
        next += step
        if (--remaining === 0) read = next
      }
      const shaped = value + profile.brightness * (value - previous)
      previous = value
      const mixed = shaped + profile.echo * echo[(head - lag) & mask]
      echo[head & mask] = shaped
      pcm[n] = Math.max(-32768, Math.min(32767, Math.round(mixed)))
      head++
    }
    return pcm
  }
}

export function characterReply(pcm: ArrayBuffer, rate: number, who: number) {
  if (rate !== 24000 || pcm.byteLength < 2 || pcm.byteLength % 2 || pcm.byteLength > 7_990_000)
    throw Error('Invalid speech')
  // Flush the delay line so the last consonant is audible.
  const frames = new Int16Array(pcm.byteLength / 2 + rate / 10)
  frames.set(new Int16Array(pcm))
  characterVoice(who, rate)(frames)
  return frames.buffer
}
