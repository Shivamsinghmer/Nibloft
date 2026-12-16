const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { connections } = require('../connections.cjs')
const server = require('../index.cjs')
const env = {
  CONNECT_ORIGIN: 'https://service.example',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  SLACK_CLIENT_ID: 'slack-id',
  SLACK_CLIENT_SECRET: 'slack-secret',
}
const verifier = '1'.repeat(64)
const hash = createHash('sha256').update(verifier).digest()
const challenge = hash.toString('hex')
function setup(mock, config = env) {
  let now = 50
  const broker = connections(mock, config, () => now)
  const call = (input) =>
    broker.handle(input, new AbortController().signal, (status, body) => ({ status, ...body }))
  const callback = (state, provider = 'google', params = 'code=demo') => {
    const response = {
      writeHead(status, headers) {
        this.status = status
        this.location = headers.Location
      },
      end() {},
    }
    broker.callback('/connect/callback/' + provider + '?state=' + state + '&' + params, response)
    return response
  }
  return {
    call,
    callback,
    expire: () => {
      now += 310000
    },
  }
}
test('OAuth start requires hosted app auth, known app and matching configuration', async (t) => {
  const app = server('', fetch, undefined, '', '', [], 'a'.repeat(32))
  await new Promise((r) => app.listen(0, '127.0.0.1', r))
  t.after(() => app.close())
  const base = 'http://127.0.0.1:' + app.address().port
  const body = JSON.stringify({ app: 'unknown', op: 'start', challenge })
  const headers = { 'Content-Type': 'application/json' }
  assert.equal((await fetch(base + '/connect', { method: 'POST', headers, body })).status, 401)
  headers.Authorization = 'Bearer ' + 'a'.repeat(32)
  assert.equal((await fetch(base + '/connect', { method: 'POST', headers, body })).status, 400)
  assert.equal((await fetch(base + '/connect/callback/google?state=no&code=no')).status, 400)
  assert.equal((await setup(fetch, {}).call({ op: 'start', app: 'tasks', challenge })).status, 503)
})
test('Google authorization requires same app, browser receipt, PKCE verifier and unused state', async () => {
  const calls = []
  const { call, callback } = setup(async (url, opts) => {
    calls.push({ url, opts })
    if (url.endsWith('userinfo')) return Response.json({ email: 'a@example.org', verified_email: true })
    return Response.json({
      access_token: 'short',
      refresh_token: 'secret-refresh',
      scope: 'https://www.googleapis.com/auth/tasks',
    })
  })
  const { url, state } = await call({ op: 'start', app: 'tasks', challenge })
  const params = new URL(url).searchParams
  assert.equal(params.get('code_challenge'), hash.toString('base64url'))
  assert.equal(params.get('redirect_uri'), env.CONNECT_ORIGIN + '/connect/callback/google')
  assert.equal(params.get('scope'), 'https://www.googleapis.com/auth/tasks email')
  assert.equal(callback(state, 'slack').status, 400)
  const back = callback(state)
  assert.equal(back.status, 302)
  assert.equal(callback(state).status, 400)
  assert.match(back.location, /^nibloft:\/\/connect\?receipt=[a-f0-9]{64}$/)
  const receipt = new URL(back.location).searchParams.get('receipt')
  const claim = { op: 'claim', app: 'tasks', verifier, state, receipt }
  for (const bad of [{ verifier: '0'.repeat(64) }, { receipt: '0'.repeat(64) }, { app: 'calendar' }])
    assert.equal((await call({ ...claim, ...bad })).status, 403)
  assert.equal(calls.length, 0)
  const [account, replay] = await Promise.all([call(claim), call(claim)])
  assert.equal(replay.status, 403)
  assert.equal(account.label, 'a@example.org')
  assert.doesNotMatch(JSON.stringify(account), /secret-refresh|short/)
  assert.equal(new URLSearchParams(calls[0].opts.body).get('code_verifier'), verifier)
  const refresh = { op: 'refresh', app: 'tasks', handle: account.handle, label: account.label }
  assert.equal((await call({ ...refresh, label: 'b@example.org' })).status, 502)
  assert.equal((await call({ ...refresh, app: 'calendar' })).status, 502)
  assert.equal((await call(refresh)).access, 'short')
  assert.equal(calls.length, 3)
  assert.equal(new URLSearchParams(calls[2].opts.body).get('refresh_token'), 'secret-refresh')
})
test('Slack requests incoming webhooks only, rejects foreign destinations and drops bot tokens', async () => {
  let hook = 'https://evil.invalid/services/test/team/value'
  const { call, callback, expire } = setup(async (url) => {
    assert.equal(url, 'https://slack.com/api/oauth.v2.access')
    return Response.json({
      access_token: 'bot-token',
      team: { name: 'Example' },
      incoming_webhook: { url: hook, channel: '#general', channel_id: 'ABC' },
    })
  })
  const start = () => call({ op: 'start', app: 'slack', challenge })
  const first = await start()
  assert.equal(new URL(first.url).searchParams.get('scope'), 'incoming-webhook')
  expire()
  assert.equal(callback(first.state, 'slack').status, 400)
  const claim = async () => {
    const { state } = await start()
    const receipt = new URL(callback(state, 'slack').location).searchParams.get('receipt')
    return call({ op: 'claim', app: 'slack', state, verifier, receipt })
  }
  assert.equal((await claim()).status, 502)
  hook = 'https://hooks.slack.com/services/test/team/value'
  assert.deepEqual(await claim(), {
    status: 200,
    label: 'Example · #general (ABC)',
    channel: '#general',
    handle: hook,
  })
})
