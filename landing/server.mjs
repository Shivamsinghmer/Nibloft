import { registrationStore } from './delivery.mjs'
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { waitlist } from './waitlist.mjs'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const types = {
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.vtt': 'text/vtt',
  '.json': 'application/json',
}
const api = waitlist(registrationStore(import.meta.dirname))
const site = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://www.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com; font-src 'self' data:; style-src 'self' 'unsafe-inline'; media-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  api.handle(req, res, () => {
    const path = req.url.split('?')[0]
    const page = /^\/(?:watch\/)?[a-z0-9-]+$/.test(path)
    const file = resolve(root, path === '/' ? 'index.html' : '.' + path + (page ? '.html' : ''))
    const type = types[extname(file)]
    if (!type || !file.startsWith(root) || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end()
      return
    }
    const stat = statSync(file, { throwIfNoEntry: false })
    if (!stat?.isFile()) {
      res.writeHead(404).end()
      return
    }
    const size = stat.size
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    const start = Number(range?.[1] || 0),
      end = Math.min(Number(range?.[2] || size - 1), size - 1)
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
      return
    }
    if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    res.writeHead(range ? 206 : 200, {
      'Content-Type': type,
      'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes',
      'Cache-Control': file.includes(sep + 'assets' + sep) ? 'public,max-age=31536000,immutable' : 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(file, { start, end })
      .on('error', () => res.destroy())
      .pipe(res)
  })
})
site.once('close', api.close)
site.listen(Number(process.env.PORT || 4173), process.env.HOST || '127.0.0.1', () =>
  console.log('Nibloft waitlist listening on port ' + site.address().port),
)
