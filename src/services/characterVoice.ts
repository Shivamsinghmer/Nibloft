// The synthesizer already supplies the character's tone. Keep the extra
// pitch lift gentle enough to preserve consonants and the rhythm of speech.
export const characterPitch = [1.2, 1.16, 1.12] as const

// One state per utterance, shared by every network block. Read slightly
// faster, then overlap a matching period to keep the original duration.
export function characterVoice(who: number, rate: number) {
  const step = characterPitch[who]
  if (!step || ![16000, 24000].includes(rate)) throw Error('Unsupported voice')
  const ms = rate / 1000
  const mask = 1023
  const input = new Int16Array(mask + 1)
  const fade = 8 * ms
  const window = Float32Array.from(
    { length: fade },
    (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 1)) / fade),
  )
  let head = 0
  let read = -20 * ms
  let next = 0
  let blend = fade

  function sample(pos: number) {
    const i = Math.floor(pos)
    return input[i & mask] + (pos - i) * (input[(i + 1) & mask] - input[i & mask])
  }
  // Compare the actual overlap, normalized by both windows' energy.
  // A short lookback avoids repeating whole syllable fragments. The
  // 11 ms lead keeps the entire search inside already received audio.
  function match() {
    const start = Math.floor(read)
    const span = Math.ceil(fade * step)
    let energy = 0
    for (let k = 0; k < span; k += 4) {
      const a = input[(start + k) & mask]
      energy += a * a
    }
    if (!energy) return read - 10 * ms

    let best = 0
    let score = -Infinity
    function compare(offset: number) {
      let product = 0,
        other = 0
      for (let k = 0; k < span; k += 4) {
        const b = input[(start + k - offset) & mask]
        product += input[(start + k) & mask] * b
        other += b * b
      }
      const similarity = (2 * product) / (energy + other)
      if (similarity > score) {
        score = similarity
        best = offset
      }
    }
    for (let offset = 4 * ms; offset <= 14 * ms; offset += 2) compare(offset)
    const coarse = best
    compare(coarse - 1)
    compare(coarse + 1)
    return read - best
  }
  return (pcm: Int16Array) => {
    for (let n = 0; n < pcm.length; n++) {
      input[head & mask] = pcm[n]
      if (blend === fade && head - read <= 11 * ms) {
        next = match()
        blend = 0
      }
      let value = sample(read)
      read += step
      if (blend < fade) {
        value += (sample(next) - value) * window[blend++]
        next += step
        if (blend === fade) read = next
      }
      pcm[n] = Math.round(value)
      head++
    }
    return pcm
  }
}

export function characterReply(pcm: ArrayBuffer, rate: number, who: number) {
  if (rate !== 24000 || pcm.byteLength < 2 || pcm.byteLength % 2 || pcm.byteLength > 7_990_000)
    throw Error('Invalid speech')
  // Flush the delay line so the last consonant is audible.
  const frames = new Int16Array(pcm.byteLength / 2 + Math.ceil(rate * 0.03))
  frames.set(new Int16Array(pcm))
  characterVoice(who, rate)(frames)
  return frames.buffer
}
