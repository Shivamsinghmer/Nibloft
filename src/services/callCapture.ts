import { toWave } from './wave.ts'

// 16 kHz mono. Retain a short lead-in for soft consonants, never a recording
// of the call. Drop all partial audio at privacy boundaries.
export function callCapture(start: () => void, finish: (wav: ArrayBuffer) => void, tooLong: () => void) {
  let noise = 65,
    hot = 0,
    quiet = 0,
    total = 0,
    active = false,
    overflow = false
  let chunks: Int16Array[] = []
  function reset() {
    hot = quiet = total = 0
    chunks = []
    active = overflow = false
  }
  function push(frame: Int16Array, playing: boolean) {
    if (!frame.length) return
    let power = 0
    for (let i = 0; i < frame.length; i++) power += frame[i] * frame[i]
    const rms = Math.sqrt(power / frame.length)
    const loud = rms > Math.max(playing ? 780 : active ? 155 : 260, noise * (playing ? 4 : active ? 1.9 : 3))
    if (!active && !loud && !playing) noise = noise * 0.94 + Math.min(rms, 420) * 0.06
    quiet = loud ? 0 : quiet + frame.length
    if (overflow) {
      if (quiet >= 8000) reset()
      return
    }
    chunks.push(frame)
    total += frame.length
    if (!active) {
      while (chunks.length > 1 && total - chunks[0].length >= 4800) total -= chunks.shift()!.length
      hot = loud ? hot + frame.length : 0
      if (hot < 1280) return
      active = true
      start()
    }
    if (total > 16000 * 44) {
      reset()
      overflow = true
      tooLong()
      return
    }
    if (quiet < 7200) return
    const pcm = new Int16Array(total)
    let at = 0
    for (const chunk of chunks) {
      pcm.set(chunk, at)
      at += chunk.length
    }
    reset()
    finish(toWave(pcm.buffer, 16000).buffer)
  }
  return { push, reset }
}
export function stopPhrase(text: string) {
  return /^(?:(?:please )?(?:stop(?: (?:speaking|talking|it))?|be quiet|quiet|pause)|bas|chup|बस|रुको|चुप)(?: please)?[.?।!]*$/iu.test(
    text.trim(),
  )
}
