import { processDue } from '../vercel-mail.mjs'

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  res.setHeader('Cache-Control', 'no-store')
  if (!secret || req.headers.authorization !== 'Bearer ' + secret || req.method !== 'GET') {
    res.writeHead(403).end()
    return
  }
  res.writeHead((await processDue(75000)) ? 204 : 503).end()
}
