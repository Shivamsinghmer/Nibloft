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
test('Gmail and Drive request separate read-only grants bound to each source', async () => {
  for (const [app, scope] of [
    ['gmail', 'gmail.readonly'],
    ['drive', 'drive.metadata.readonly'],
  ]) {
    const full = 'https://www.googleapis.com/auth/' + scope
    const { call, callback } = setup(async (url) =>
      url.endsWith('userinfo')
        ? Response.json({ email: 'owner@example.org', verified_email: true })
        : Response.json({ access_token: 'short', refresh_token: 'sealed-source', scope: full }),
    )
    const start = await call({ app, op: 'start', challenge })
    const params = new URL(start.url).searchParams
    assert.equal(params.get('scope'), full + ' email')
    assert.equal(params.get('code_challenge_method'), 'S256')
    const state = params.get('state')
    const receipt = new URL(callback(state).location).searchParams.get('receipt')
    const grant = await call({ op: 'claim', app, verifier, state, receipt })
    assert.equal(grant.status, 200)
    const refresh = (key) => call({ op: 'refresh', app: key, label: grant.label, handle: grant.handle })
    assert.equal((await refresh(app)).access, 'short')
    for (const other of ['calendar', 'tasks', 'drive', 'gmail'].filter((k) => k !== app)) {
      assert.equal((await refresh(other)).status, 502)
    }
  }
})
test('Gmail and Drive upgrades require both requested scopes, explicit consent and a separate grant', async () => {
  for (const [app, read, write] of [
    ['gmail', 'gmail.readonly', 'gmail.compose'],
    ['drive', 'drive.metadata.readonly', 'drive.file'],
  ]) {
    const prefix = 'https://www.googleapis.com/auth/'
    const scopes = prefix + read + ' ' + prefix + write
    let granted = prefix + read
    const { call, callback } = setup(async (url) =>
      url.endsWith('userinfo')
        ? Response.json({ email: 'owner@example.org', verified_email: true })
        : Response.json({ access_token: 'short', refresh_token: 'private', scope: granted }),
    )
    const enroll = async () => {
      const start = await call({ app, op: 'start', challenge, twoWay: true })
      const params = new URL(start.url).searchParams
      assert.equal(params.get('scope'), scopes + ' email')
      const state = params.get('state')
      const receipt = new URL(callback(state).location).searchParams.get('receipt')
      return call({ op: 'claim', app, verifier, state, receipt })
    }
    assert.equal((await enroll()).status, 502)
    granted = scopes
    const { handle, label, twoWay } = await enroll()
    assert.equal(twoWay, true)
    assert.equal((await call({ app, op: 'refresh', label, handle })).status, 502)
    assert.equal((await call({ app, op: 'refresh', label, handle, twoWay })).access, 'short')
  }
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
test('two-way Slack seals bot credentials and only updates its own unchanged channel messages', async () => {
  const scope = 'channels:history,chat:write,incoming-webhook'
  const ts = '1800000001.000034'
  let msg = {
    type: 'message',
    ts,
    user: 'UOWN',
    blocks: [{ type: 'section', text: { type: 'plain_text', text: 'Lab at two' } }],
  }
  const writes = []
  const { call, callback } = setup(
    async (url, opts) => {
      if (url.endsWith('/oauth.v2.access'))
        return Response.json({
          scope,
          access_token: 'bot-token',
          team: { name: 'Test' },
          bot_user_id: 'UOWN',
          incoming_webhook: { channel: '#study', channel_id: 'CSTUDY' },
        })
      assert.equal(opts.headers.Authorization, 'Bearer bot-token')
      if (url.includes('conversations.history')) {
        const query = new URL(url).searchParams
        assert.equal(query.get('channel'), 'CSTUDY')
        if (query.has('latest')) {
          assert.equal(query.get('latest'), ts)
          assert.equal(query.get('inclusive'), 'true')
        }
        return Response.json({
          ok: true,
          messages: [
            msg,
            { type: 'message', user: 'UPERSON', ts: '1800000000.000013', text: 'Hello' },
            { type: 'message', ts: '1800000000.000014', text: 'my password is test' },
          ],
        })
      }
      const body = JSON.parse(opts.body)
      writes.push({ url, body })
      return Response.json({ ok: true, ts, channel: 'CSTUDY' })
    },
    { ...env, SLACK_TWO_WAY: '1' },
  )
  const start = await call({ app: 'slack', op: 'start', twoWay: true, challenge })
  assert.deepEqual(
    new Set(new URL(start.url).searchParams.get('scope').split(',')),
    new Set(scope.split(',')),
  )
  const receipt = new URL(callback(start.state, 'slack').location).searchParams.get('receipt')
  const account = await call({ op: 'claim', app: 'slack', state: start.state, receipt, verifier })
  assert.equal(account.twoWay, true)
  assert.doesNotMatch(JSON.stringify(account), /bot-token/)
  const read = { app: 'slack', op: 'history', label: account.label, handle: account.handle }
  assert.equal((await call({ ...read, label: 'other' })).status, 502)
  assert.equal((await call({ ...read, channel: 'COTHER' })).status, 'rejected')
  const history = await call(read)
  assert.equal(history.items.length, 2)
  assert.deepEqual(
    history.items.map((m) => m.editable),
    [true, false],
  )
  const edit = { ...read, op: 'update', text: 'Lab at four', ts, version: history.items[0].version }
  assert.equal((await call({ ...edit, text: '@everyone' })).status, 'rejected')
  assert.equal((await call({ ...edit, version: 'stale' })).status, 'stale')
  msg.user = 'UPERSON'
  assert.equal((await call(edit)).status, 'stale')
  msg.user = 'UOWN'
  msg.edited = { ts: '1800000009.000012' }
  assert.equal((await call(edit)).status, 'stale')
  delete msg.edited
  assert.equal(writes.length, 0)
  assert.equal((await call(edit)).status, 'saved')
  assert.equal(writes[0].url, 'https://slack.com/api/chat.update')
  assert.equal(writes[0].body.ts, ts)
  assert.equal(writes[0].body.channel, 'CSTUDY')
  assert.equal(writes[0].body.blocks[0].text.text, 'Lab at four')
  assert.equal((await call({ ...read, op: 'post', text: 'Hello' })).status, 'saved')
  assert.equal(writes[1].url, 'https://slack.com/api/chat.postMessage')
  assert.equal(writes[1].body.ts, undefined)
})
test('Slack rejects grants without bot scopes and direct message destinations', () => {
  const { grant, scopes } = require('../slack.cjs')
  const auth = {
    bot_user_id: 'UBOT',
    scope: scopes,
    access_token: 'example',
    incoming_webhook: { channel_id: 'D123', channel: '@person' },
  }
  assert.throws(() => grant(auth))
  assert.throws(() =>
    grant({ ...auth, scope: 'incoming-webhook', incoming_webhook: { channel_id: 'C123', channel: '#team' } }),
  )
})

test('a single Google approval covers exactly the six requested API scopes and binds the account', async () => {
  let scope
  const { call, callback } = setup(async (url) =>
    url.endsWith('userinfo')
      ? Response.json({ email: 'owner@example.org', verified_email: true })
      : Response.json({ access_token: 'short', refresh_token: 'secret', scope }),
  )
  const app = 'google'
  assert.equal((await call({ app, op: 'start', challenge })).status, 400)
  const enroll = async (partial) => {
    const start = await call({ app, op: 'start', twoWay: true, challenge })
    const params = new URL(start.url).searchParams
    const required = [
      'calendar.events.owned',
      'tasks',
      'gmail.readonly',
      'gmail.compose',
      'drive.metadata.readonly',
      'drive.file',
    ].map((x) => 'https://www.googleapis.com/auth/' + x)
    assert.deepEqual(params.get('scope').split(' '), [...required, 'email'])
    scope = required.filter((_, i) => partial !== i).join(' ')
    const state = params.get('state')
    const receipt = new URL(callback(state).location).searchParams.get('receipt')
    return call({ app, op: 'claim', verifier, state, receipt })
  }
  for (let i = 0; i < 6; i++) assert.equal((await enroll(i)).status, 502)
  const { handle, label, twoWay } = await enroll()
  assert.match(handle, /^g1\./)
  assert.equal(twoWay, true)
  for (const app of ['drive', 'calendar', 'gmail', 'tasks']) {
    const refresh = { op: 'refresh', app, handle, label, twoWay }
    assert.equal((await call(refresh)).access, 'short')
    assert.equal((await call({ ...refresh, label: 'wrong@example.org' })).status, 502)
    assert.equal((await call({ ...refresh, twoWay: false })).status, 403)
    assert.equal((await call({ ...refresh, handle: handle.slice(3) })).status, 502)
  }
})
