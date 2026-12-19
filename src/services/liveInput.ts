import { liveAudio } from './liveAudio.ts'

// Old relays only transcribe. New relays can also prepare conversational
// audio with the current call history. Never send saved notes on this route.
export function liveInput(
  connect: () => WebSocket | Promise<WebSocket>,
  context?: () => { who: number; history: string[]; prefix?: string } | undefined,
  exhausted?: () => void,
) {
  let session: string | undefined
  let replies = false
  let continuations = false
  let blocked = false
  let audio: ReturnType<typeof liveAudio> | undefined
  function discard() {
    if (audio) {
      audio.fail()
      audio = undefined
      if (ready) send('cancel')
    }
  }
  function endFrame() {
    const info = replies && context?.()
    if (!info || (info.prefix && !continuations)) return 'end'
    const packet = 'end ' + JSON.stringify(info)
    return packet.length <= 4800 ? packet : 'end'
  }
  let socket: WebSocket | undefined,
    ready = false,
    closed = false,
    next = 0,
    id = 0,
    queued = 0,
    tries = 0
  let pending: ArrayBuffer[] = []
  let retry: ReturnType<typeof setTimeout> | undefined
  let resolve: ((text: string | undefined) => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined
  let ending = false
  let unfinished = false
  let tentative: Promise<string | undefined> | undefined
  function settle(text?: string) {
    clearTimeout(timer)
    const accept = resolve
    resolve = undefined
    ending = false
    id = 0
    pending = []
    queued = 0
    accept?.(text)
  }
  function lost() {
    const current = socket
    socket = undefined
    ready = false
    session = undefined
    replies = false
    discard()
    clearTimeout(deadline)
    settle()
    current?.close()
    if (!closed && ++tries < 4) retry = setTimeout(open, tries * 800)
  }
  function send(data: string | ArrayBuffer) {
    try {
      if (socket?.readyState !== 1) throw Error('socket')
      socket.send(data)
    } catch {
      lost()
    }
  }
  async function open() {
    if (closed) return
    try {
      const opening = connect()
      const ws = opening instanceof Promise ? await opening : opening
      if (closed) {
        ws.close()
        return
      }
      socket = ws
      deadline = setTimeout(lost, 5000)
      ws.onerror = ws.onclose = () => {
        if (ws === socket) lost()
      }
      ws.onmessage = ({ data }) => {
        if (ws !== socket) return
        try {
          const msg = JSON.parse(String(data))
          if (msg.event === 'credits') {
            close()
            exhausted?.()
            return
          }
          if (msg.event === 'ready' && !ready) {
            session = typeof msg.session === 'string' ? msg.session : undefined
            ready = true
            replies = msg.replies === true
            continuations = msg.continuations === true
            tries = 0
            clearTimeout(deadline)
            if (id) {
              send('start ' + id)
              for (const buffer of pending) send(buffer)
              pending = []
              if (ending) send(endFrame())
            }
          } else if (audio && msg.id === audio.id) {
            audio.accept(msg)
          } else if (id && msg.id === id && ending) {
            if (msg.event === 'blocked') {
              blocked = true
              settle('')
            } else if (msg.event === 'final' && typeof msg.text === 'string' && msg.text.length <= 700) {
              if (replies && msg.audio === true) audio = liveAudio(id)
              unfinished =
                /\b(?:about|because|the|a|an|my|to|for|with|of|and|or|how do|what is|why does)[.,!?…]*$/i.test(
                  msg.text.trim(),
                )
              settle(msg.text.trim())
            } else lost()
          }
        } catch {
          lost()
        }
      }
    } catch {
      lost()
    }
  }
  function cancel() {
    discard()
    tentative = undefined
    if (id && ready && !ending) send('end')
    settle()
  }
  function begin() {
    cancel()
    blocked = false
    unfinished = false
    if (!socket) return
    id = ++next
    if (ready) send('start ' + id)
  }
  function write(frame: Int16Array) {
    if (!id) return
    for (let i = 0; i < frame.length && id; i += 6400) {
      const buffer = frame.slice(i, i + 6400).buffer
      if (ready) send(buffer)
      else if ((queued += buffer.byteLength) <= 96000) pending.push(buffer)
      else settle()
    }
  }
  function finalize() {
    if (!id || ending) return
    ending = true
    return new Promise<string | undefined>((done) => {
      resolve = done
      // Bound the extra wait before sending the complete clip on a stalled
      // stream. Allow a cold socket longer to finish its handshake.
      timer = setTimeout(lost, ready ? 720 : 1100)
      if (ready) send(endFrame())
    })
  }
  function early() {
    tentative = finalize()
  }
  function finish() {
    const final = tentative ?? finalize()
    tentative = undefined
    return final
  }
  function close() {
    closed = true
    clearTimeout(retry)
    lost()
  }
  open()
  // Recognition and generation may run while we wait for more speech.
  // Allow extra time for a dangling phrase, but never delay a stop command.
  function pauseMs() {
    if (unfinished) return 700
    if ((ending && replies) || audio) return 520
    return 0
  }
  return {
    begin,
    write,
    early,
    finish,
    cancel,
    close,
    session: () => session,
    audio: () => audio,
    discard,
    blocked: () => blocked,
    pauseMs,
  }
}
