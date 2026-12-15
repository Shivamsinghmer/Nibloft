import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { mailSettings, resendMailer } from './welcome.mjs'

// Calls are restricted to the server. Only the signup endpoint is exposed to visitors.
export function supabaseRPC(url, secret, request = fetch) {
  if (!url || !secret) throw Error('Waitlist requires SUPABASE_URL and SUPABASE_SECRET_KEY.')
  const base = new URL(url)
  if (base.protocol !== 'https:' || !base.hostname.endsWith('.supabase.co'))
    throw Error('Expected a Supabase project URL.')
  return async (name, body = {}) => {
    const response = await request(new URL('/rest/v1/rpc/' + name, base), {
      method: 'POST',
      redirect: 'error',
      headers: { apikey: secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) throw Error('Waitlist RPC returned HTTP ' + response.status)
    if (response.status !== 204) return response.json()
  }
}

export function registrationStore(directory) {
  // Explicit, isolated browser smoke tests must never contact Resend or Supabase.
  if (process.env.WAITLIST_DB === ':memory:') {
    const rows = new Set()
    return { register: async (email) => rows.add(email), close: () => rows.clear() }
  }
  let local = {}
  try {
    local = parseEnv(readFileSync(resolve(directory, '.env'), 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const url = process.env.SUPABASE_URL || local.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY || local.SUPABASE_SECRET_KEY
  return deliveryQueue(supabaseRPC(url, key), resendMailer(mailSettings(directory)))
}

export async function processWelcome(rpc, deliver) {
  const [job] = await rpc('claim_nibloft_welcome')
  if (!job) return false
  const { address, message_key, attempt } = job
  let provider_id = null
  try {
    provider_id = await deliver(address, message_key)
  } catch {
    console.warn('Welcome not accepted. Scheduling a retry in Supabase.')
  }
  await rpc('finish_nibloft_welcome', { message_key, attempt, provider_id })
  return true
}

export function deliveryQueue(rpc, deliver) {
  let timer,
    closed = false,
    busy = false,
    wake = false
  function schedule(delay) {
    if (closed || !deliver) return
    if (busy) {
      wake = true
      return
    }
    clearTimeout(timer)
    timer = setTimeout(pump, delay)
    timer.unref()
  }
  async function pump() {
    busy = true
    let delay = 60000
    try {
      if (await processWelcome(rpc, deliver)) delay = 1000
    } catch {
      console.warn('Unable to process the Supabase welcome queue. Will retry.')
    } finally {
      busy = false
      schedule(wake ? 1000 : delay)
      wake = false
    }
  }
  schedule(0)
  return {
    async register(address, form_name, source_tag) {
      await rpc('join_nibloft_waitlist', { address, form_name, source_tag })
      schedule(0)
    },
    close() {
      closed = true
      clearTimeout(timer)
    },
  }
}
