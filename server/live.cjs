'use strict'
const { WebSocketServer, WebSocket } = require('ws')
const { containsSecret } = require('../supabase/functions/_shared/guardrails.ts')
const languages = require('../src/data/languages.json')
const { listenURL } = require('./voice.cjs')

// Recheck active students off the audio path. Sign-out, suspension, expired
// sessions and unavailable verification all stop the relay. Never count a
// recheck as a new call, and never run overlapping checks.
function watchStudent(check, owner, close, interval = 30000) {
  if (!owner) return () => {}
  let disposed = false
  let timer = setTimeout(renew, interval)
  async function renew() {
    try {
      const verified = await check()
      if (disposed) return
      if (verified.status !== 200 || verified.owner !== owner) return close()
      timer = setTimeout(renew, interval)
    } catch {
      if (!disposed) close()
    }
  }
  return () => {
    disposed = true
    clearTimeout(timer)
  }
}

// Only the paired Android client may use this relay. No query-string
// credentials, caller-controlled destinations, saved notes or tool access.
function attachLive(
  app,
  verify,
  key,
  dial = (url, opts) => new WebSocket(url, opts),
  prepare,
  warm,
  createSpeech,
  record,
  reserve,
) {
  const server = new WebSocketServer({ noServer: true, maxPayload: 16000, perMessageDeflate: false })
  const opens = []
  app.on('upgrade', async (req, socket, head) => {
    const deny = () => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    socket.on('error', () => socket.destroy())
    const route = /^\/live\?level=([567])&lang=([a-zA-Z-]+)$/.exec(req.url)
    const lang = route?.[2]
    if (
      !key ||
      req.method !== 'GET' ||
      !lang ||
      lang === 'auto' ||
      !languages.some((row) => row[0] === lang && row[5] !== 'world') ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return deny()
    const verified = await verify(req.headers.authorization, 'call')
    if (socket.destroyed) return
    if (verified.status !== 200) return deny()
    const now = Date.now()
    while (opens.length && opens[0] <= now - 60000) opens.shift()
    if (opens.length >= 12 || server.clients.size >= 3) return deny()
    opens.push(now)
    server.handleUpgrade(req, socket, head, async (client) => {
      client.on('error', () => client.terminate())
      const reservation = verified.owner && reserve ? await reserve(verified.owner, 'call') : undefined
      if (client.readyState !== 1) {
        void reservation?.settle?.(false)
        return
      }
      if (reservation && reservation.status !== 200) {
        client.send(JSON.stringify({ event: reservation.status === 402 ? 'credits' : 'unavailable' }))
        return client.close()
      }
      const unwatch = watchStudent(() => verify(req.headers.authorization, 'request'), verified.owner, close)
      let counted = false
      let upstream,
        closed = false,
        ready = false,
        current = 0,
        last = 0,
        turnBytes = 0,
        total = 0,
        count = 0
      const finals = []
      const synthesis = createSpeech?.()
      let answer
      function cancelAnswer() {
        answer?.abort()
        answer = undefined
      }
      function prepareTurn(turn, text, tentative) {
        const { id, context } = turn
        if (!text || !context || id !== last || !prepare) return
        const controller = new AbortController()
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
        const question = context.prefix ? context.prefix + ' ' + text : text
        const run = prepare(context, question, signal, (packet) => {
          if (closed || answer !== controller || last !== id || signal.aborted) return
          if (client.bufferedAmount > 512000) return close()
          tell({ ...packet, id })
        })
        if (!run) return
        answer = controller
        if (!tentative) return run
        // A late partial can start text generation only. Gate synthesis and
        // playback on the exact final, including punctuation and corrections.
        const confirmed = new Promise((resolve) => {
          turn.draft = { text, controller, confirm: () => resolve(true) }
          signal.addEventListener('abort', () => resolve(false), { once: true })
        })
        void run(confirmed).catch(close)
      }
      function tell(payload) {
        if (client.readyState === 1) client.send(JSON.stringify(payload))
      }
      let startedAt = 0
      let timeout = setTimeout(close, 185000)
      function close() {
        if (closed) return
        closed = true
        if (reservation)
          void reservation.settle(
            counted,
            counted
              ? Math.max(1, Math.min(reservation.units, Math.ceil((Date.now() - startedAt) / 1000)))
              : 1,
          )
        unwatch()
        cancelAnswer()
        clearTimeout(timeout)
        synthesis?.close()
        upstream?.close()
        client.close()
      }
      client.on('error', close)
      client.on('close', close)
      try {
        upstream = dial(listenURL(lang, 'fast'), {
          headers: { 'api-subscription-key': key },
          handshakeTimeout: 6000,
          maxPayload: 256 * 1024,
          perMessageDeflate: false,
        })
      } catch {
        return close()
      }
      upstream.on('error', close)
      upstream.on('close', close)
      upstream.on('message', (data) => {
        if (closed) return
        try {
          const msg = JSON.parse(data.toString())
          if (msg.event === 'session.begin' && !ready) {
            ready = true
            // Overlap the first TLS handshake with the caller getting ready.
            warm?.()
            synthesis?.warm()
            let session
            if (reservation) {
              startedAt = Date.now()
              session = reservation.start(() => {
                counted = true
              })
              clearTimeout(timeout)
              timeout = setTimeout(() => {
                if (reservation.units < 180) tell({ event: 'credits' })
                close()
              }, reservation.units * 1000)
            }
            tell({ event: 'ready', session, ...(prepare ? { replies: true, continuations: true } : {}) })
          } else if (msg.event === 'error') close()
          else if (msg.event === 'transcript.partial') {
            const turn = finals[0]
            if (!turn || turn.draft || turn.id !== last || !turn.context) return
            const text = typeof msg.text === 'string' ? msg.text.trim() : ''
            if (text.length <= 700 && /[?!.।]$/u.test(text) && !containsSecret(text))
              prepareTurn(turn, text, true)
          } else if (msg.event === 'transcript.final') {
            const turn = finals.shift()
            if (!turn) return close()
            const { id, draft } = turn
            const text = typeof msg.text === 'string' ? msg.text.trim() : ''
            const matches = draft && draft.text === text && !draft.controller.signal.aborted && id === last
            if (draft && !matches) draft.controller.abort()
            if (text.length > 700 || containsSecret(text)) return tell({ event: 'blocked', id })
            if (!counted && text && verified.owner) {
              counted = true
              if (!reservation) void record?.(req.headers.authorization, 'call')
            }
            const run = matches ? undefined : prepareTurn(turn, text, false)
            tell({ event: 'final', id, text, ...(matches || run ? { audio: true } : {}) })
            if (matches) draft.confirm()
            if (run) void run().catch(close)
          }
        } catch {
          close()
        }
      })
      client.on('message', (data, binary) => {
        if (closed || !ready || upstream.readyState !== 1 || upstream.bufferedAmount > 128000) return close()
        try {
          if (binary) {
            total += data.length
            turnBytes += data.length
            if (
              !current ||
              !data.length ||
              data.length % 2 ||
              turnBytes > 32000 * 45 ||
              total > 32000 * (reservation?.units ?? 183)
            )
              return close()
            upstream.send(JSON.stringify({ event: 'audio_input', audio: data.toString('base64') }))
          } else if (data.toString() === 'cancel') {
            cancelAnswer()
            if (finals.length) finals[finals.length - 1].context = undefined
          } else if (
            (data.toString() === 'end' || data.toString().startsWith('end ')) &&
            current &&
            turnBytes
          ) {
            let context
            if (prepare && data.length > 4) {
              const { who, history, prefix, studio, companion } = JSON.parse(data.toString().slice(4))
              if (prefix === undefined || (typeof prefix === 'string' && prefix.length <= 700))
                context = {
                  who,
                  history,
                  prefix,
                  level: Number(route[1]),
                  language: lang,
                  synthesis,
                  ...(verified.owner && reservation?.status === 200 && studio === true
                    ? { studio: true, paid: reservation.paid === true }
                    : {}),
                  ...(reservation?.paid &&
                  ((who === 2 && companion === 'lumi') || (who === 0 && companion === 'dash'))
                    ? { companion }
                    : {}),
                }
            }
            finals.push({ id: current, context })
            current = 0
            upstream.send(JSON.stringify({ event: 'speech_end' }))
          } else {
            const id = Number(/^start ([1-9]\d{0,5})$/.exec(data.toString())?.[1])
            if (!id || current || id <= last || finals.length >= 2 || ++count > 80) return close()
            cancelAnswer()
            warm?.()
            synthesis?.warm()
            last = current = id
            turnBytes = 0
            upstream.send(JSON.stringify({ event: 'speech_start' }))
          }
        } catch {
          close()
        }
      })
    })
  })
}
module.exports = { attachLive, watchStudent }
