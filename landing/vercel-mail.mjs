import { setTimeout as delay } from 'node:timers/promises'
import { processWelcome, supabaseRPC } from './delivery.mjs'
import { resendMailer } from './welcome.mjs'

export const rpc = supabaseRPC(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY)
const deliver = resendMailer({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM })

// Supabase atomically leases a job, so concurrent invocations can safely share the queue.
export async function processDue(budget = 10000) {
  if (!deliver) throw Error('Welcome mail is not configured.')
  const end = Date.now() + budget
  let failed = false
  do {
    const found = await processWelcome(rpc, async (...args) => {
      try {
        return await deliver(...args)
      } catch (error) {
        failed = true
        throw error
      }
    })
    if (!found || failed) break
    await delay(650)
  } while (Date.now() < end)
  return !failed
}

export async function afterSignup() {
  try {
    if (await processDue()) return
  } catch {
    console.warn('Could not process the welcome queue. Retrying.')
  }
  // First retry becomes eligible after 30 seconds. Later work stays in Supabase.
  await delay(31000)
  await processDue()
}
