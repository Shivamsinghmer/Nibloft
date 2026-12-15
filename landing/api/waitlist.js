import { waitUntil } from '@vercel/functions'
import { waitlist } from '../waitlist.mjs'
import { afterSignup, rpc } from '../vercel-mail.mjs'

const api = waitlist({
  async register(address, form_name, source_tag) {
    await rpc('join_nibloft_waitlist', { address, form_name, source_tag })
    waitUntil(afterSignup().catch(() => console.warn('Welcome queue retry deferred.')))
  },
})

export default function handler(req, res) {
  req.url = '/api/waitlist'
  return api.handle(req, res)
}
