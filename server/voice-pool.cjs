'use strict'
const { Pool, buildConnector } = require('undici')

// A normal pause between two spoken turns often exceeds fetch's idle timeout.
// Retain only transport connections, never request bodies or model responses.
function voicePool(dial = buildConnector({ timeout: 4000, allowH2: false })) {
  const origin = new URL('https://api.sarvam.ai')
  let spare,
    opening = false,
    closed = false
  const pool = new Pool(origin, {
    connections: 5,
    keepAliveTimeout: 30000,
    keepAliveMaxTimeout: 30000,
    allowH2: false,
    connect(options, accept) {
      const socket = spare
      spare = undefined
      if (socket && !socket.destroyed && socket.writable && !socket.readableEnded) {
        queueMicrotask(() => accept(null, socket))
        return
      }
      dial(options, accept)
    },
  })
  function warm() {
    if (closed || opening || pool.stats.free || spare) return
    opening = true
    const { hostname, protocol } = origin
    // Establish TLS while speech is arriving. No provider request is made.
    dial({ hostname, servername: hostname, protocol, port: '443' }, (error, socket) => {
      opening = false
      if (error) return
      if (closed || pool.stats.free) return socket.destroy()
      spare = socket
      const expiry = setTimeout(() => {
        if (spare === socket) {
          spare = undefined
          socket.destroy()
        }
      }, 6000)
      expiry.unref()
      socket.once('close', () => {
        clearTimeout(expiry)
        if (spare === socket) spare = undefined
      })
    })
  }
  function request(url, options) {
    if (new URL(url).origin !== origin.origin) throw Error('unexpected voice destination')
    return fetch(url, { ...options, redirect: 'error', dispatcher: pool })
  }
  function close() {
    closed = true
    spare?.destroy()
    return pool.destroy()
  }
  return { request, warm, close }
}
module.exports = { voicePool }
