import { isIP } from 'node:net'
import { isUtf8 } from 'node:buffer'

export function waitlist(store) {
  const clients = new Map()
  const handle = async (req, res, next) => {
    if (req.url.split('?')[0] !== '/api/waitlist') return next()
    const send = (status) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ ok: status === 200 }))
    }
    if (req.method !== 'POST') return send(405)
    if (req.headers['sec-fetch-site'] === 'cross-site') return send(403)
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415)
    const forwarded = req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()
    const ip =
      (process.env.VERCEL === '1' || process.env.TRUST_PROXY === '1') && isIP(forwarded ?? '')
        ? forwarded
        : req.socket.remoteAddress
    const now = Date.now()
    const limit = clients.get(ip)
    if (!limit || now >= limit.expires) {
      if (clients.size > 4096)
        for (const [key, { expires }] of clients) if (expires < now) clients.delete(key)
      if (clients.size > 8192) return send(429)
      clients.set(ip, { count: 1, expires: now + 60000 })
    } else if (++limit.count > 15) return send(429)
    let data
    try {
      let bytes = 0
      const chunks = []
      if (Number(req.headers['content-length']) > 2048) return send(413)
      // Vercel may have parsed the JSON before invoking the handler.
      const parsed = req.body
      const stream = parsed === undefined ? req : [Buffer.from(JSON.stringify(parsed))]
      for await (const chunk of stream) {
        bytes += chunk.length
        if (bytes > 2048) return send(413)
        chunks.push(chunk)
      }
      const body = Buffer.concat(chunks)
      if (!isUtf8(body)) return send(400)
      data = JSON.parse(body.toString())
    } catch {
      return send(400)
    }
    if (data?.company) return send(200)
    const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : ''
    const [name, domain, ...rest] = email.split('@')
    if (
      email.length > 254 ||
      !domain ||
      rest.length ||
      !name ||
      name.length > 64 ||
      name.startsWith('.') ||
      name.endsWith('.') ||
      name.includes('..') ||
      !/^[a-z0-9.!#$%&'*+/=?^_{}|~\x60-]+$/.test(name) ||
      !domain.includes('.') ||
      domain.split('.').some((label) => !/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/.test(label))
    )
      return send(400)
    try {
      const form = ['hero', 'loft'].includes(data.form) ? data.form : 'direct'
      const tag =
        typeof data.source === 'string' && /^[a-z0-9_-]{1,64}$/i.test(data.source)
          ? data.source.toLowerCase()
          : null
      await store.register(email, form, tag)
      send(200)
    } catch {
      send(503)
    }
  }
  return {
    handle,
    close: () => store.close(),
  }
}
