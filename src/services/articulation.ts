// A packed cue represents 25 ms of sound. Loudness drives jaw opening,
// spectral tilt separates round vowels from wide, bright consonants.
export const cueMs = 25
export function analyzeVoice(samples: Int16Array, rate: number) {
  const window = (rate * cueMs) / 1000
  const cues = new Uint8Array(Math.ceil(samples.length / window))
  for (let frame = 0; frame < cues.length; frame++) {
    const start = Math.round(frame * window),
      end = Math.min(Math.round((frame + 1) * window), samples.length)
    let power = 0,
      edges = 0
    for (let i = start; i < end; i++) {
      const value = samples[i]
      power += value * value
      if (i > start) edges += (value - samples[i - 1]) ** 2
    }
    const rms = Math.sqrt(power / (end - start))
    if (rms < 120) continue
    const brightness = Math.min(1, (Math.sqrt(edges / power) * rate) / 8400)
    const open = Math.min(1, Math.log1p((rms - 120) / 360) / 2.6) * (1 - 0.41 * brightness)
    cues[frame] = Math.round(open * 15) * 16 + Math.round(brightness * 15)
  }
  return cues
}
export type Mouth = { open: number; wide: number }
const closed: Mouth = { open: 0, wide: 0 }
export function atTime(cues: Uint8Array, ms: number): Mouth {
  if (!Number.isFinite(ms) || ms < 0 || ms >= cues.length * cueMs) return closed
  const t = ms / cueMs,
    i = Math.floor(t),
    f = t - i
  const a = cues[i],
    b = cues[i + 1] ?? 0
  const open = ((a >> 4) * (1 - f) + (b >> 4) * f) / 15
  return { open, wide: open ? ((a & 15) * (1 - f) + (b & 15) * f) / 15 : 0 }
}

// Device TTS exposes word boundaries rather than PCM. Estimate the sounds
// between boundaries, leaving breaks at punctuation and closed consonants.
export function wordCues(text: string, rate: number) {
  const marks: number[] = []
  for (const ch of text.toLowerCase()) {
    const gap = /[\s,.;:?!…।。，？！]/u.test(ch)
    const shut = /[bmpबपम]/u.test(ch)
    const round = /[ouwोूुॉउओ]/u.test(ch)
    const wide = /[eiyिीेइए]/u.test(ch)
    const cue = gap || shut ? 0 : round ? 0xb1 : wide ? 0x9e : /[aआा]/u.test(ch) ? 0xe6 : 0x68
    const duration = gap && ch !== ' ' ? 6 : gap ? 2 : 3
    for (let k = 0; k < Math.max(1, Math.round(duration / rate)); k++) marks.push(cue)
  }
  return Uint8Array.from(marks)
}

type Source = { who: number; motion?: number; reaction?: boolean; read: (now: number) => Mouth }
let source: Source | undefined
// Ownership prevents a late stop event from silencing a newer playback.
export function animateVoice(who: number, read: Source['read'], motion?: number, reaction = false) {
  const track = { who, read, motion, reaction }
  source = track
  return () => {
    if (source === track) source = undefined
  }
}
export function voiceFrame(who: number, now: number): Mouth & { motion?: number; reaction?: boolean } {
  if (source?.who !== who) return closed
  return { ...source.read(now), motion: source.motion, reaction: source.reaction }
}

// Keep only the compact cues, never the user's audio or call transcript.
// The Android output head counts mono PCM frames since the last flush.
export function callTimeline() {
  let written = 0,
    position = 0,
    updated = 0,
    running = false
  const queue: { start: number; end: number; cues: Uint8Array }[] = []
  return {
    append(samples: Int16Array) {
      const end = written + samples.length
      queue.push({ start: written, end, cues: analyzeVoice(samples, 16000) })
      written = end
    },
    sync(frames: number, playing: boolean, now: number) {
      position = frames
      updated = now
      running = playing
      while (queue.length && queue[0].end <= frames) queue.shift()
    },
    read(now: number) {
      const elapsed = now - updated
      if (!running || elapsed > 180) return closed
      const frame = position + Math.max(0, elapsed) * 16
      const part = queue.find((q) => q.start <= frame && q.end > frame)
      return part ? atTime(part.cues, (frame - part.start) / 16) : closed
    },
  }
}
