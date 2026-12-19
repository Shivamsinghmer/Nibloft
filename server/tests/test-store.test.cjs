const { test } = require('node:test')
const assert = require('node:assert/strict')
const { subscription, customerFor } = require('../billing.cjs')
const { fromEnvironment } = require('../index.cjs')
const owner = '00000000-0000-4000-8000-000000000001'
const id = customerFor(owner)
const future = new Date(Date.now() + 600000).toISOString()
const grant = { product_identifier: 'monthly', expires_date: future }
function customer(overrides = {}) {
  return {
    original_app_user_id: id,
    entitlements: { pro: grant },
    subscriptions: { monthly: { store: 'test_store', is_sandbox: true, expires_date: future, ...overrides } },
  }
}
test('only matching unexpired test subscriptions grant the simulated plan', () => {
  const read = (c) => subscription(c, id, 'pro', Date.now())
  assert.equal(read(customer()).renews, true)
  assert.equal(read(customer({ unsubscribe_detected_at: 'today' })).renews, false)
  for (const change of [
    { store: 'play_store' },
    { is_sandbox: false },
    { expires_date: null },
    { expires_date: 'invalid' },
    { expires_date: '2020-01-01' },
    { refunded_at: 'today' },
  ])
    assert.equal(read(customer(change)), null)
  assert.equal(read({ ...customer(), entitlements: {} }), null)
  assert.equal(read({ ...customer(), entitlements: { pro: { ...grant, expires_date: '2021-01-01' } } }), null)
  assert.throws(() => read({ ...customer(), original_app_user_id: customerFor('other') }))
  assert.throws(() => read({}))
})
test('authenticated test balance ignores client claims and preserves usage across renewals and refunds', async (t) => {
  const env = {
    NIBLOFT_HOSTED: '1',
    STUDENT_ONLY: '1',
    STUDENT_TEST_CREDITS: '1',
    STUDENT_SUPABASE_URL: 'https://project.supabase.co',
    STUDENT_SUPABASE_PUBLISHABLE_KEY: 'public',
    GOOGLE_CLIENT_ID: 'client',
    GOOGLE_CLIENT_SECRET: 'secret',
    CONNECT_ORIGIN: 'https://example.org',
    REVENUECAT_TEST_KEY: 'test_abcdefghijklmnop',
    REVENUECAT_ENTITLEMENT: 'pro',
  }
  let calls = 0,
    status = customer(),
    usage = 1
  const api = fromEnvironment(env, async (url, init) => {
    if (url.endsWith('/rpc/student_access')) return Response.json({ status: 'ok', owner })
    if (url.endsWith('/rpc/student_test_credits')) {
      assert.deepEqual(JSON.parse(init.body), { operation: 'balance' })
      return Response.json({
        status: 'ok',
        simulation: true,
        free: 20,
        paid: 40,
        used: usage,
        monthly: usage + 1,
        trial: 12,
        seconds: 72,
        photos: 9,
      })
    }
    calls++
    assert.equal(url, 'https://api.revenuecat.com/v1/subscribers/' + id)
    assert.equal(init.headers.Authorization, 'Bearer ' + env.REVENUECAT_TEST_KEY)
    assert.equal(init.redirect, 'error')
    if (!status) throw Error('network')
    return Response.json({ subscriber: status })
  })
  await new Promise((r) => api.listen(0, '127.0.0.1', r))
  t.after(() => api.close())
  const origin = 'http://127.0.0.1:' + api.address().port
  const auth = await fetch(origin + '/student', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app: 'google', op: 'start', challenge: 'c'.repeat(64), billingSandbox: true }),
  })
  const { state } = await auth.json()
  const callback = await fetch(origin + '/connect/callback/google?code=dummy&state=' + state, {
    redirect: 'manual',
  })
  assert.match(callback.headers.get('location'), /^niblofttest:\/\/signin\?receipt=[a-f0-9]{64}$/)
  const post = (body = {}, token = 'Bearer a.b.c') =>
    fetch('http://127.0.0.1:' + api.address().port + '/billing/test', {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await post({}, '')).status, 401)
  assert.equal((await post({ owner, paid: true })).status, 400)
  assert.equal(calls, 0)
  // Mirror the phone check. Refreshing the same receipt after a restart
  // or a restore must keep today's usage, including after it expires.
  const expired = customer({ expires_date: '2020-01-01' })
  const balance = async (tier, daily, remaining) => {
    const response = await post()
    assert.equal(response.status, 200)
    const b = await response.json()
    assert.deepEqual([b.tier, b.daily, b.remaining, !!b.active], [tier, daily, remaining, tier === 'paid'])
    assert.deepEqual(
      [b.voice.limit, b.voice.remaining, b.media.limit, b.media.remaining],
      tier === 'paid' ? [1200, 1128, 60, 51] : [120, 108, 0, 0],
    )
  }
  status = expired
  await balance('free', 20, 18)
  status = customer()
  const paid = await (await post()).json()
  assert.equal(paid.remaining, 39)
  assert.equal(paid.id, id)
  assert.equal(paid.simulation, true)
  usage = 2
  await balance('paid', 40, 38)
  await balance('paid', 40, 38)
  status = expired
  await balance('free', 20, 17)
  status = customer()
  await balance('paid', 40, 38)
  status = customer({ refunded_at: future })
  await balance('free', 20, 17)
  usage = 21
  assert.equal((await (await post()).json()).remaining, 0)
  status = customer()
  assert.equal((await (await post()).json()).remaining, 19)
  status = null
  assert.equal((await post()).status, 503)
  env.REVENUECAT_TEST_KEY = 'goog_not_a_test_key'
  assert.equal((await post()).status, 404)
})
