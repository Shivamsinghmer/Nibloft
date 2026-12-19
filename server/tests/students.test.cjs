const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { fromEnvironment } = require('../index.cjs')
const { connections } = require('../connections.cjs')
const { studentAccess } = require('../students.cjs')
const env = {
  NIBLOFT_HOSTED: '1',
  STUDENT_ONLY: '1',
  STUDENT_SUPABASE_URL: 'https://project.supabase.co',
  STUDENT_SUPABASE_PUBLISHABLE_KEY: 'public-test',
  GOOGLE_CLIENT_ID: 'example-client',
  GOOGLE_CLIENT_SECRET: 'secret',
  CONNECT_ORIGIN: 'https://example.org',
}
const owner = '00000000-0000-4000-8000-000000000001'
const hash = (value) => createHash('sha256').update(value).digest('hex')
const verifier = 'c'.repeat(64)
const start = { app: 'google', op: 'start', challenge: hash(verifier) }
const access = 'header.payload.signature'
test('student-only deployments fail closed without Google or Supabase configuration', () => {
  for (const key of [
    'STUDENT_SUPABASE_URL',
    'STUDENT_SUPABASE_PUBLISHABLE_KEY',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'CONNECT_ORIGIN',
  ]) {
    assert.throws(() => fromEnvironment({ ...env, [key]: '' }), /Student authentication/)
  }
})
test('student login is separate from grants, nonce checked by Auth, only receipt in URL, single claim', async (t) => {
  let nonce,
    claims = 0
  const server = fromEnvironment(env, async (url, init) => {
    if (url.includes('oauth2.googleapis.com')) {
      const params = new URLSearchParams(init.body)
      assert.equal(params.get('code_verifier'), verifier)
      claims++
      return Response.json({ access_token: 'temporary-google', id_token: 'id-token' })
    }
    const body = JSON.parse(init.body)
    if (url.endsWith('grant_type=id_token')) {
      assert.equal(hash(body.nonce), nonce)
      assert.equal(body.id_token, 'id-token')
      assert.equal(body.provider, 'google')
      return Response.json({
        user: { id: owner, email: 'student@example.org' },
        access_token: access,
        expires_in: 3600,
        refresh_token: 'rotation',
      })
    }
    assert.ok(url.endsWith('/rpc/student_access'))
    assert.equal(init.headers.Authorization, 'Bearer ' + access)
    return Response.json({ status: 'ok', owner })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (input, path = '/student') =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  assert.equal((await post(start, '/connect')).status, 401)
  assert.equal((await post({ ...start, app: 'slack' })).status, 400)
  const { state, url } = await (await post(start)).json()
  const params = new URL(url).searchParams
  nonce = params.get('nonce')
  assert.equal(params.get('scope'), 'openid email profile')
  assert.equal(params.get('code_challenge'), Buffer.from(start.challenge, 'hex').toString('base64url'))
  const callback = await fetch(base + '/connect/callback/google?code=private&state=' + state, {
    redirect: 'manual',
  })
  const redirect = new URL(callback.headers.get('location'))
  assert.equal(redirect.protocol, 'nibloft:')
  assert.equal(redirect.hostname, 'signin')
  assert.deepEqual([...redirect.searchParams.keys()], ['receipt'])
  const claim = { app: 'google', op: 'claim', state, verifier, receipt: redirect.searchParams.get('receipt') }
  assert.equal((await post({ ...claim, verifier: 'a'.repeat(64) })).status, 403)
  const result = await (await post(claim)).json()
  assert.equal(result.owner, owner)
  assert.equal(result.access, access)
  assert.ok(!JSON.stringify(result).includes('temporary-google'))
  assert.equal((await post(claim)).status, 403)
  assert.equal(claims, 1)
  assert.equal(
    (await fetch(base + '/health', { headers: { Authorization: 'Bearer ' + access } })).status,
    200,
  )
})
test('student-only mode refuses preview keys, unavailable Auth, suspended accounts and exhausted budgets', async () => {
  const old = 'b'.repeat(40)
  let state = 'restricted'
  const client = studentAccess(
    async (_, opts) => {
      assert.equal(JSON.parse(opts.body).operation, 'call')
      if (state === 'error') throw Error('offline')
      return Response.json({ status: state, owner })
    },
    env,
    old,
  )
  assert.equal((await client.verify('Bearer ' + old)).status, 401)
  for (const [mode, code] of [
    ['restricted', 403],
    ['limited', 429],
    ['error', 503],
    ['invalid', 401],
    ['ok', 200],
  ]) {
    state = mode
    assert.equal((await client.verify('Bearer ' + access, 'call')).status, code)
  }
})
test('Google credentials and pending authorisations are bound to the approved student', async () => {
  let refreshes = 0
  const broker = connections(async (url, init) => {
    if (url.includes('userinfo')) return Response.json({ email: 'x@example.org', verified_email: true })
    if (init.body.includes('grant_type=refresh_token')) refreshes++
    return Response.json({
      access_token: 'token',
      refresh_token: 'refresh',
      scope: 'https://www.googleapis.com/auth/tasks',
    })
  }, env)
  const post = (input, who) =>
    broker.handle(input, new AbortController().signal, (status, result) => ({ status, ...result }), who)
  const { state } = await post({ ...start, app: 'tasks' }, owner)
  let receipt
  broker.callback('/connect/callback/google?state=' + state + '&code=code', {
    writeHead: (_, headers) => (receipt = new URL(headers.Location).searchParams.get('receipt')),
    end() {},
  })
  const claim = { op: 'claim', app: 'tasks', state, receipt, verifier }
  assert.equal((await post(claim, 'other')).status, 403)
  const { label, handle } = await post(claim, owner)
  const refresh = { op: 'refresh', app: 'tasks', label, handle }
  assert.notEqual((await post(refresh, 'other')).status, 200)
  assert.notEqual((await post(refresh, '')).status, 200)
  assert.equal(refreshes, 0)
  assert.equal((await post(refresh, owner)).access, 'token')
})

test('signed-in students cannot use legacy Slack grants or replay a different student’s channel', async () => {
  const configuration = {
    ...env,
    SLACK_CLIENT_ID: 'id',
    SLACK_CLIENT_SECRET: 'server-only',
    SLACK_TWO_WAY: '1',
  }
  let reads = 0
  const broker = connections(async (url) => {
    if (url.endsWith('oauth.v2.access'))
      return Response.json({
        ok: true,
        scope: 'incoming-webhook,channels:history,chat:write',
        access_token: 'mock',
        team: { name: 'Test' },
        bot_user_id: 'U123',
        incoming_webhook: { channel_id: 'C123', channel: '#demo' },
      })
    reads++
    return Response.json({ ok: true, messages: [] })
  }, configuration)
  const post = (input, who) =>
    broker.handle(input, new AbortController().signal, (status, result) => ({ status, ...result }), who)
  const slack = { ...start, app: 'slack' }
  assert.equal((await post(slack, owner)).status, 403)
  const { state } = await post({ ...slack, twoWay: true }, owner)
  let receipt
  broker.callback('/connect/callback/slack?state=' + state + '&code=code', {
    writeHead: (_, headers) => (receipt = new URL(headers.Location).searchParams.get('receipt')),
    end() {},
  })
  const { label, handle } = await post({ app: 'slack', op: 'claim', state, verifier, receipt }, owner)
  const read = { app: 'slack', op: 'history', label, handle }
  for (const other of ['', 'other']) assert.notEqual((await post(read, other)).status, 200)
  assert.equal(reads, 0)
  assert.equal((await post(read, owner)).status, 200)
  assert.equal(reads, 1)
})
test('active call guard rechecks ownership, closes revoked sessions, and stops after disposal', async () => {
  const { watchStudent } = require('../live.cjs')
  for (const result of [{ status: 403 }, { status: 503 }, { status: 200, owner: 'other' }]) {
    let checks = 0
    const closed = Promise.withResolvers()
    const stop = watchStudent(
      async () => (++checks === 1 ? { status: 200, owner } : result),
      owner,
      closed.resolve,
      3,
    )
    await closed.promise
    stop()
    assert.equal(checks, 2)
  }
  let touched = false
  const stop = watchStudent(
    async () => {
      touched = true
    },
    owner,
    () => {
      touched = true
    },
    1,
  )
  stop()
  await new Promise((r) => setTimeout(r, 12))
  assert.equal(touched, false)
})
test('test counter records only successful student generations and never stores the prompt', async (t) => {
  const records = []
  const app = fromEnvironment(
    { ...env, STUDENT_TEST_CREDITS: '1', SARVAM_API_KEY: 'mock' },
    async (url, opts) => {
      if (url.endsWith('/rpc/student_access')) return Response.json({ status: 'ok', owner })
      if (url.endsWith('/rpc/student_test_credits')) {
        records.push([JSON.parse(opts.body), opts.headers.Authorization])
        return Response.json({ status: 'ok' })
      }
      return Response.json({ choices: [{ message: { content: 'Hi!' } }] })
    },
  )
  await new Promise((r) => app.listen(0, '127.0.0.1', r))
  t.after(() => app.close())
  const post = (text) =>
    fetch('http://127.0.0.1:' + app.address().port + '/chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, level: 5, who: 0, language: 'en-IN', history: [] }),
    })
  assert.equal((await post('I am 14 years old')).status, 403)
  assert.equal((await post('')).status, 400)
  assert.equal((await post('Hello')).status, 200)
  assert.deepEqual(records, [[{ operation: 'chat' }, 'Bearer ' + access]])
})
