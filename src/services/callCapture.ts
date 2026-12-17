import { toWave } from './wave.ts'

// 16 kHz mono. Retain a short lead-in for soft consonants, never a recording
// of the call. Drop all partial audio at privacy boundaries.
export function callCapture(
  start: (detectedAfterMs: number) => void,
  finish: (wav: ArrayBuffer, quietMs: number, voicedMs: number) => void,
  tooLong: () => void,
  stream?: (frame: Int16Array) => void,
  endpoint?: { early: () => void; begin: () => void; pauseMs?: () => number },
) {
  let noise = 65,
    hot = 0,
    quiet = 0,
    total = 0,
    active = false,
    overflow = false
  let voiced = 0
  let provisional = false,
    restarts = 0
  let chunks: Int16Array[] = []
  function reset() {
    hot = quiet = total = voiced = 0
    provisional = false
    restarts = 0
    chunks = []
    active = overflow = false
  }
  function push(frame: Int16Array, playing: boolean, pending = false) {
    if (!frame.length) return
    let power = 0
    for (let i = 0; i < frame.length; i++) power += frame[i] * frame[i]
    const rms = Math.sqrt(power / frame.length)
    // While waiting on the network, reject quiet bumps and short clicks
    // instead of throwing away an answer that hasn't started playing yet.
    const waiting = pending && !playing && !active
    const loud =
      rms >
      Math.max(playing ? 780 : active ? 155 : waiting ? 520 : 260, noise * (playing ? 4 : active ? 2.1 : 3))
    if (!active && !loud && !playing) noise = noise * 0.94 + Math.min(rms, 420) * 0.06
    quiet = loud ? 0 : quiet + frame.length
    if (overflow) {
      if (quiet >= 8000) reset()
      return
    }
    chunks.push(frame)
    total += frame.length
    if (active && loud) voiced += frame.length
    if (!active) {
      while (chunks.length > 1 && total - chunks[0].length >= 4800) total -= chunks.shift()!.length
      hot = loud ? hot + frame.length : 0
      // Keep the 80 ms barge-in when audible. While waiting for an answer
      // require a longer voiced run, preserving its onset in the lead-in.
      if (hot < (waiting ? 3520 : 1280)) return
      active = true
      voiced = hot
      start(hot / 16)
      for (const chunk of chunks) stream?.(chunk)
    } else if (provisional && loud) {
      // Speech resumed inside a natural pause. Invalidate the early result
      // and replay the complete phrase, including its original lead-in.
      provisional = false
      restarts++
      endpoint?.begin()
      // Batch the replay so a hesitation doesn't flood the native bridge
      // with hundreds of tiny WebSocket writes.
      const replay = new Int16Array(total)
      let offset = 0
      for (const chunk of chunks) {
        replay.set(chunk, offset)
        offset += chunk.length
      }
      stream?.(replay)
    } else if (!provisional) stream?.(frame)
    if (total > 16000 * 44) {
      reset()
      overflow = true
      tooLong()
      return
    }
    // Overlap endpoint detection and recognition. Never deliver a partial
    // answer or let an early result authorize a tool.
    // Keep recognition overlapped even on short questions with several
    // pauses. Bound replay work more tightly on long utterances.
    const short = total <= 64000
    const gap = restarts < 2 ? 960 : 1600
    if (endpoint && !provisional && restarts < (short ? 4 : 2) && total <= 160000 && quiet >= gap) {
      provisional = true
      endpoint.early()
    }
    if (quiet < (endpoint && short ? 4160 : 5600)) return
    if (provisional && quiet < (endpoint?.pauseMs?.() ?? 0) * 16) return
    const pcm = new Int16Array(total)
    let at = 0
    for (const chunk of chunks) {
      pcm.set(chunk, at)
      at += chunk.length
    }
    const quietMs = quiet / 16,
      voicedMs = voiced / 16
    reset()
    finish(toWave(pcm.buffer, 16000).buffer, quietMs, voicedMs)
  }
  return { push, reset }
}
// Exact social turns only. A greeting with a request must reach the normal
// conversation path, and resumed conversations use their approved context.
export function shortTurn(text: string, opening: boolean) {
  const key = text
    .toLowerCase()
    .trim()
    .replace(/[?!.,।]+$/u, '')
    .replace(/[, ]+(zippy|folio|inky)$/u, '')
  if (opening && /^(?:hello|hey|hi|हेलो|हैलो|नमस्ते)$/u.test(key)) return 'hello'
  if (/^(?:can you hear me|are you there|can you hear me now|आवाज़ आ रही है|सुन रहे हो)$/u.test(key))
    return 'check'
  if (/^(?:thanks|thank you|thanks a lot|thank you so much|शुक्रिया|धन्यवाद)$/u.test(key)) return 'thanks'
}
export function stopPhrase(text: string) {
  return /^(?:(?:please )?(?:stop(?: (?:speaking|talking|it))?|be quiet|quiet|pause)|bas|chup|बस|रुको|चुप)(?: please)?[.?।!]*$/iu.test(
    text.trim(),
  )
}
