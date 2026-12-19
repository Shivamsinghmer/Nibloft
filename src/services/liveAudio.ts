import { toByteArray } from 'base64-js'

// An early reply may arrive before the phone finishes its local command and
// safety checks. Hold it until the matching final turn is accepted.
export function liveAudio(id: number) {
  const frames: Uint8Array[] = []
  let complete = false,
    failed = false,
    bytes = 0
  let wake: (() => void) | undefined
  // Allow long replies to drain. Time out silence between packets, never
  // the duration of the whole sentence.
  let deadline = setTimeout(fail, 1600)
  function fail() {
    clearTimeout(deadline)
    failed = true
    frames.length = 0
    wake?.()
  }
  function accept(msg: { event: string; reply?: string; studio?: boolean; data?: string }) {
    if (complete || failed) return
    if (msg.event === 'done') {
      complete = true
      clearTimeout(deadline)
    } else if (msg.event === 'audio' && typeof msg.data === 'string' && msg.data.length <= 16000) {
      if (!bytes) {
        if (typeof msg.reply !== 'string' || msg.reply.length > 3000) return fail()
        frames.push(
          new TextEncoder().encode(
            JSON.stringify({ reply: msg.reply, ...(msg.studio === true ? { studio: true } : {}) }) + '\n',
          ),
        )
      }
      const block = toByteArray(msg.data)
      bytes += block.length
      if (!block.length || bytes > 1152000 || frames.length > 256) return fail()
      clearTimeout(deadline)
      deadline = setTimeout(fail, 2000)
      frames.push(block)
    } else return fail()
    wake?.()
  }
  async function read() {
    if (!frames.length && !failed && !complete)
      await new Promise<void>((resolve) => {
        wake = resolve
      })
    wake = undefined
    if (failed) throw Error('live audio unavailable')
    const value = frames.shift()
    return { value, done: !value }
  }
  return { id, accept, fail, read, cancel: async () => fail() }
}
