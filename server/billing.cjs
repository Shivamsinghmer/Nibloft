'use strict'
const { createHash, randomUUID } = require('node:crypto')

function customerFor(owner, play = false) {
  return (
    (play ? 'nb_play_' : 'nb_test_') +
    createHash('sha256')
      .update('nibloft/' + (play ? 'play' : 'test') + '/v1/' + owner)
      .digest('hex')
  )
}

function subscription(customer, id, entitlement, now, play = false, productId = 'nibloft_pro') {
  if (customer?.original_app_user_id !== id || !customer.entitlements || !customer.subscriptions)
    throw Error('Wrong or incomplete customer')
  if (!Object.hasOwn(customer.entitlements, entitlement)) return null
  const grant = customer.entitlements[entitlement]
  const product = grant?.product_identifier
  if (!product || !Object.hasOwn(customer.subscriptions, product)) return null
  const sub = customer.subscriptions[product]
  if (!sub || sub.refunded_at != null) return null
  if (play) {
    if (product.split(':')[0] !== productId || sub.store !== 'play_store' || sub.is_sandbox !== false)
      return null
  } else if (sub.is_sandbox !== true || sub.store !== 'test_store') return null
  const until = Math.min(Date.parse(grant.expires_date), Date.parse(sub.expires_date))
  return Number.isFinite(until) && until > now ? { until, renews: sub.unsubscribe_detected_at == null } : null
}

function billing(env, request) {
  const enforce = env.STUDENT_CREDIT_ENFORCEMENT === '1'
  const play = env.BILLING_MODE === 'play'
  const product = env.PLAY_PRODUCT_ID || 'nibloft_pro'
  const cache = new Map()
  const writer = env.STUDENT_CREDIT_WRITER
  function configuration() {
    const key = play ? env.REVENUECAT_PLAY_KEY : env.REVENUECAT_TEST_KEY
    const entitlement = env.REVENUECAT_ENTITLEMENT?.trim()
    const valid = play ? /^goog_[a-zA-Z0-9_-]{12,100}$/ : /^test_[a-zA-Z0-9_-]{12,100}$/
    if (
      env.STUDENT_ONLY !== '1' ||
      !valid.test(key) ||
      !entitlement ||
      entitlement.length > 128 ||
      (!play && env.STUDENT_TEST_CREDITS !== '1') ||
      (env.BILLING_MODE && !['test', 'play'].includes(env.BILLING_MODE))
    )
      return
    return { key, entitlement }
  }
  if ((enforce && (!/^[a-f0-9]{64}$/.test(writer) || !configuration())) || (play && !enforce))
    throw Error('Missing student billing configuration')
  async function lookup(owner, signal, force = false) {
    const last = cache.get(owner)
    if (!force && last && last.until > Date.now()) return last.active
    const { key, entitlement } = configuration()
    const id = customerFor(owner, play)
    const response = await request('https://api.revenuecat.com/v1/subscribers/' + id, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
    })
    if (!response.ok) throw Error('Subscription check failed')
    const active = subscription(
      (await response.json()).subscriber,
      id,
      entitlement,
      Date.now(),
      play,
      product,
    )
    if (cache.size >= 1000) cache.delete(cache.keys().next().value)
    cache.set(owner, { active, until: Math.min(active?.until ?? Infinity, Date.now() + 60000) })
    return active
  }
  async function status(owner, channel, signal, balance, end) {
    const config = configuration()
    if (!owner || !config || (channel === 'test' && play) || (channel === 'play' && !play))
      return end(404, {})
    try {
      const [usage, active] = await Promise.all([balance(), lookup(owner, signal, true)])
      if (usage?.status === 'limited') return end(429, {})
      if (
        usage?.status !== 'ok' ||
        ![usage.free, usage.paid, usage.used].every(Number.isSafeInteger) ||
        usage.free < 1 ||
        usage.paid <= usage.free ||
        usage.used < 0
      )
        return end(503, {})
      const daily = active ? usage.paid : usage.free
      return end(200, {
        simulation: !play,
        enforced: enforce,
        id: customerFor(owner, play),
        key: channel === 'balance' ? '' : config.key,
        active,
        tier: active ? 'paid' : 'free',
        daily,
        freeDaily: usage.free,
        paidDaily: usage.paid,
        remaining: Math.max(0, daily - (active ? usage.used : (usage.monthly ?? usage.used))),
        chatPeriod: active ? 'day' : 'month',
        ...(Number.isSafeInteger(usage.trial) &&
        Number.isSafeInteger(usage.seconds) &&
        Number.isSafeInteger(usage.photos)
          ? {
              voice: {
                limit: active ? 1200 : 120,
                remaining: Math.max(0, active ? 1200 - usage.seconds : 120 - usage.trial),
              },
              media: { limit: active ? 60 : 0, remaining: active ? Math.max(0, 60 - usage.photos) : 0 },
            }
          : {}),
        product: play ? product : undefined,
      })
    } catch {
      return end(503, {})
    }
  }
  // Call-bound HTTP fallbacks must match an open socket for this student.
  const sessions = new Map()
  function covered(owner, token) {
    const session = sessions.get(token)
    if (!session || session.owner !== owner || session.until <= Date.now() || session.remaining <= 0)
      return false
    session.remaining--
    session.count()
    return true
  }
  async function reserve(student, kind, amount = kind === 'call' ? 180 : 1) {
    const ticket = randomUUID()
    async function rpc(action, pro = false, units = amount) {
      const r = await request(env.STUDENT_SUPABASE_URL + '/rest/v1/rpc/student_credit_operation', {
        method: 'POST',
        headers: { apikey: env.STUDENT_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ writer, student, kind, ticket, action, pro, amount: units }),
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
      })
      if (!r.ok) throw Error('Quota unavailable')
      return await r.json()
    }
    let settled = false
    async function settle(success, used = amount) {
      if (settled) return
      settled = true
      sessions.delete(ticket)
      for (let i = 0; i < 3; i++) {
        try {
          if ((await rpc(success ? 'spend' : 'release', false, used)).status === 'ok') return
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 150 * (i + 1)))
      }
      console.warn('Could not settle a credit reservation')
    }
    try {
      // Never spend the one-time trial for an active subscriber.
      const paid = !!(await lookup(student, AbortSignal.timeout(6000)))
      const result = await rpc('reserve', paid)
      if (result.status === 'exhausted') return { status: 402 }
      if (result.status === 'ok') {
        const units = result.units ?? amount
        if (!Number.isSafeInteger(units) || units < 1 || units > amount) throw Error('Invalid hold')
        return {
          status: 200,
          settle,
          paid,
          units,
          start(count) {
            if (kind !== 'call' || settled) return
            sessions.set(ticket, { owner: student, until: Date.now() + units * 1000, count, remaining: 80 })
            return ticket
          },
        }
      }
      return { status: 503 }
    } catch {
      void settle(false)
      return { status: 503 }
    }
  }
  return {
    status,
    covered,
    pro: async (owner, signal) => !!(enforce && owner && (await lookup(owner, signal, true))),
    reserve: enforce ? reserve : undefined,
  }
}
module.exports = { billing, customerFor, subscription }
