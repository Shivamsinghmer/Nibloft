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

// A receipt for the requested signup. Keep launch announcements separate.
export function welcomeEmail() {
  return {
    subject: 'Your Nibloft waitlist confirmation',
    text: [
      'Hi there,',
      'Thanks for joining the Nibloft waitlist. Your spot is confirmed.',
      'I’ll email you when Nibloft is ready to try. There’s nothing else you need to do.',
      'Shivam from Nibloft',
      'If you didn’t sign up, you can ignore this email.',
    ].join('\n\n'),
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
