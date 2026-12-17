'use strict'
const { WebSocket } = require('ws')
const { speechConfig } = require('./voice.cjs')
const { spokenText } = require('../src/services/spokenText.ts')

// Some 24 kHz streams start with a tiny transient followed by ~100 ms of
// silence. Examine only the first packet, keep 12 ms before the first
// quiet consonant and leave at least 100 ms of PCM for the phone.
function trimPadding(pcm) {
  const limit = Math.min(120 * 24, Math.floor(pcm.length / 2) - 2400)
  if (limit < 40 * 24) return pcm
  let sample = 0
  while (sample < limit) {
    const magnitude = Math.abs(pcm.readInt16LE(sample * 2))
    if (magnitude > (sample < 48 ? 256 : 8)) break
    sample++
  }
  return sample < 40 * 24 ? pcm : pcm.subarray((sample - 12 * 24) * 2)
}

// Exactly one upstream connection per authenticated call. There is no
// upstream cancel frame, so retire the socket on interruption. Only a
// completed utterance may leave a reusable connection behind.
function liveSpeech(key, dial = (url, options) => new WebSocket(url, options)) {
  let socket,
    active,
    closed = false,
    attempts = 0

  function retire(ws) {
    if (!ws || socket !== ws) return
    socket = undefined
    active?.finish(false)
    if (ws.readyState < WebSocket.CLOSING) ws.terminate()
  }

  function warm() {
    if (closed || socket || attempts >= 12) return
    attempts++
    try {
      const ws = dial(
        'wss://api.sarvam.ai/text-to-speech/ws?model=bulbul:v4-flash&send_completion_event=true',
        {
          headers: { 'api-subscription-key': key },
          handshakeTimeout: 3000,
          maxPayload: 256 * 1024,
          perMessageDeflate: false,
        },
      )
      socket = ws
      ws.on('error', () => retire(ws))
      ws.on('close', (code) => {
        if (code >= 4000 && code < 5000) attempts = 12
        retire(ws)
      })
      ws.on('message', (data) => {
        if (ws !== socket || closed) return
        try {
          const packet = JSON.parse(data.toString())
          if (packet.type === 'error') return retire(ws)
          if (packet.type === 'audio') {
            if (!active || typeof packet.data?.audio !== 'string') return retire(ws)
            active.push(Buffer.from(packet.data.audio, 'base64'))
          } else if (packet.type === 'event' && packet.data?.event_type === 'final') {
            active?.finish(true)
          }
        } catch {
          retire(ws)
        }
      })
    } catch {
      retire(socket)
    }
  }

  function stream(input, signal) {
    const ws = socket
    if (closed || signal.aborted || ws?.readyState !== WebSocket.OPEN || active || input.text.length > 2500)
      return
    const cancel = () => retire(ws)
    return new ReadableStream({
      start(controller) {
        let bytes = 0
        // Leave time for the HTTP fallback before the phone's first audio timeout.
        const timer = setTimeout(cancel, 720)
        signal.addEventListener('abort', cancel, { once: true })
        active = {
          push(chunk) {
            if (!chunk.length || (bytes += chunk.length) > 1152000) return cancel()
            clearTimeout(timer)
            controller.enqueue(bytes === chunk.length ? trimPadding(chunk) : chunk)
          },
          finish(ok) {
            clearTimeout(timer)
            signal.removeEventListener('abort', cancel)
            active = undefined
            if (ok && bytes >= 4800 && !(bytes % 2)) controller.close()
            else controller.error(Error('speech interrupted'))
          },
        }
        try {
          ws.send(JSON.stringify({ type: 'config', data: speechConfig(input, true) }))
          ws.send(JSON.stringify({ type: 'text', data: { text: spokenText(input.text) } }))
          ws.send(JSON.stringify({ type: 'flush' }))
        } catch {
          cancel()
        }
      },
      cancel,
    })
  }
  return {
    warm,
    stream,
    close() {
      closed = true
      retire(socket)
    },
  }
}
module.exports = { liveSpeech }
