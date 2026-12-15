import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { resolve } from 'node:path'

function readSettings(file) {
  try {
    return parseEnv(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

// Read only the mail settings. Never copy server secrets into Vite's client environment.
export function mailSettings(directory) {
  const local = readSettings(resolve(directory, '.env'))
  const shared = readSettings(resolve(directory, '../server/.env'))
  const apiKey = process.env.RESEND_API_KEY || local.RESEND_API_KEY || shared.RESEND_API_KEY
  const from =
    process.env.RESEND_FROM ||
    process.env.MAIL_FROM ||
    local.RESEND_FROM ||
    local.MAIL_FROM ||
    shared.MAIL_FROM ||
    shared.RESEND_FROM
  return { apiKey, from }
}

const subject = 'You’re on the Nibloft waitlist!'
const intro = 'Thanks for joining the Nibloft waitlist. We’re glad you’re here.'
const note =
  'Some days you want to talk about a big win. Other days you just want to vent on the way home from class. We’re building Nibloft for both.'
const next = 'We’ll email you when Zippy, Folio and Inky are ready to meet you.'
const signature = 'The Nibloft team'
const reason =
  'You’re receiving this because this address was added to the Nibloft waitlist. If that wasn’t you, you can ignore this email.'
export function welcomeEmail() {
  const banner = readFileSync(new URL('./welcome.jpg', import.meta.url)).toString('base64')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title>
<style>@media(max-width:540px){.page{padding:16px 10px!important}.letter{padding:27px 22px 30px!important}.title{font-size:31px!important}.note{font-size:16px!important;line-height:25px!important}}</style></head>
<body style="margin:0;background:#f1eeff;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">A little hello from Zippy, Folio and Inky. We’ll be in touch when the loft opens.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f1eeff"><tr><td align="center" class="page" style="padding:36px 16px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" bgcolor="#fffefa" style="width:100%;max-width:600px;background:#fffefa;border-radius:26px;overflow:hidden;box-shadow:0 10px 30px #3726650d">
<tr><td><img src="cid:nibloft-meadow" alt="Zippy, Folio and Inky welcome you to Nibloft" width="600" style="width:100%;display:block;height:auto;border-radius:26px 26px 0 0"></td></tr>
<tr><td class="letter" align="left" style="padding:35px 44px 38px;font-family:'Trebuchet MS',Arial,sans-serif;color:#2c2150">
<h1 class="title" style="margin:0 0 18px;font-size:40px;font-weight:800;letter-spacing:-1.6px;line-height:1.16;color:#291d50">You’re on <span style="color:#6643d8">the list!</span></h1>
<p class="note" style="margin:0 0 15px;font-size:18px;line-height:28px;color:#493e66">${intro}</p>
<p class="note" style="margin:0 0 15px;font-size:18px;line-height:28px;color:#493e66">${note}</p>
<p class="note" style="margin:0 0 22px;font-size:18px;line-height:28px;color:#493e66">${next}</p>
<p style="margin:0;font-size:17px;line-height:25px;color:#382663">See you in the loft,<br><strong>${signature}</strong></p>
</td></tr></table>
<table role="presentation" width="490" border="0" cellpadding="0" cellspacing="0" style="max-width:490px;width:100%"><tr><td align="center" style="padding:20px 14px;color:#675d82;font:13px/20px Arial,sans-serif">${reason}</td></tr></table>
</td></tr></table></body></html>`
  return {
    subject,
    html,
    text: [intro, note, next, 'See you in the loft,\n' + signature, reason].join('\n\n'),
    attachments: [
      { filename: 'nibloft.jpg', content: banner, content_type: 'image/jpeg', content_id: 'nibloft-meadow' },
    ],
  }
}
export function resendMailer({ apiKey, from }, request = fetch) {
  if (!apiKey || !from) {
    console.warn('Waitlist mail is offline. Set RESEND_API_KEY and MAIL_FROM to enable the queue.')
    return null
  }
  const message = welcomeEmail()
  const sender = from.includes('<') ? from : 'Nibloft <' + from + '>'
  return async (email, key) => {
    const response = await request('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'nibloft-welcome/' + key,
      },
      body: JSON.stringify({ ...message, from: sender, to: [email] }),
      signal: AbortSignal.timeout(12000),
    })
    const result = await response.json()
    if (!response.ok || !result.id) throw new Error('Resend HTTP ' + response.status)
    return result.id
  }
}
