const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once, EventEmitter } = require('node:events')
const { WebSocket } = require('ws')
const { fromEnvironment } = require('../index.cjs')
const { billing, subscription, customerFor } = require('../billing.cjs')
const owner = '00000000-0000-4000-8000-000000000001'
const conf = {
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
  STUDENT_CREDIT_WRITER: '3'.repeat(64),
  STUDENT_CREDIT_ENFORCEMENT: '1',
  SARVAM_API_KEY: 'fake',
}
const until = new Date(Date.now() + 300000).toISOString()
function info(play = false) {
  const key = play ? 'nibloft_pro' : 'monthly'
  return {
    original_app_user_id: customerFor(owner, play),
    entitlements: { pro: { product_identifier: key, expires_date: until } },
    subscriptions: {
      [key]: { store: play ? 'play_store' : 'test_store', is_sandbox: !play, expires_date: until },
    },
  }
}
test('Play validation is isolated from Test Store, unrelated products, refunds and license testers', () => {
  const play = info(true)
  const read = () => subscription(play, customerFor(owner, true), 'pro', Date.now(), true)
  assert.notEqual(customerFor(owner), customerFor(owner, true))
  assert.equal(read().until, Date.parse(until))
  const plan = play.subscriptions.nibloft_pro
  plan.unsubscribe_detected_at = 'now'
  assert.equal(read().renews, false)
  plan.is_sandbox = true
  assert.equal(read(), null)
  plan.is_sandbox = false
  plan.refunded_at = 'today'
  assert.equal(read(), null)
  assert.equal(subscription(info(), customerFor(owner), 'pro', Date.now(), true), null)
  assert.equal(subscription(info(true), customerFor(owner, true), 'pro', Date.now(), true, 'wrong'), null)
  assert.throws(() => billing({ ...conf, BILLING_MODE: 'play' }))
  assert.throws(() => billing({ ...conf, STUDENT_CREDIT_WRITER: '' }))
})
test('enforcement blocks chat and voice before provider access, returns failed chat and silent-call credits', async (t) => {
  let calls = 0,
    voice = 0,
    full = true,
    pro = false,
    fail = false
  const operations = []
  const server = fromEnvironment(
    conf,
    async (url, opts) => {
      if (url.endsWith('student_access')) return Response.json({ status: 'ok', owner })
      if (url.endsWith('student_credit_operation')) {
        const input = JSON.parse(opts.body)
        assert.equal(input.student, owner)
        assert.equal(input.writer, conf.STUDENT_CREDIT_WRITER)
        operations.push(input)
        return Response.json({ status: full && input.action === 'reserve' ? 'exhausted' : 'ok' })
      }
      if (url.includes('revenuecat.com')) {
        const customer = info()
        if (!pro) customer.entitlements = {}
        return Response.json({ subscriber: customer })
      }
      if (url.endsWith('/v2/chat/completions') && JSON.parse(opts.body).model === 'gemma4') {
        const data = JSON.parse(opts.body)
        assert.equal(data.tools, undefined)
        if (!fail) {
          assert.match(data.messages[0].content, /Lumi|Dash/)
          assert.doesNotMatch(data.messages[0].content, /Zippy|Inky/)
        }
        assert.match(data.messages.at(-1).content[1].image_url.url, /^data:image\/jpeg;base64,/)
        return fail
          ? new Response(null, { status: 502 })
          : Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'A coral reef.' } }] })
      }
      calls++
      return fail
        ? new Response(null, { status: 502 })
        : Response.json({ choices: [{ message: { content: 'Ok.' } }] })
    },
    () => {
      voice++
      const stream = new EventEmitter()
      stream.readyState = 1
      stream.send = (raw) => {
        if (JSON.parse(raw).event === 'speech_end')
          queueMicrotask(() =>
            stream.emit('message', JSON.stringify({ event: 'transcript.final', text: 'Hello' })),
          )
      }
      stream.close = () => {}
      queueMicrotask(() => stream.emit('message', JSON.stringify({ event: 'session.begin' })))
      return stream
    },
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const root = '127.0.0.1:' + server.address().port
  const headers = { Authorization: 'Bearer a.b.c', 'Content-Type': 'application/json' }
  const chat = () =>
    fetch('http://' + root + '/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tier: 'paid', level: 5, who: 1, text: 'Hello', history: [], language: 'en-IN' }),
    })
  assert.equal((await chat()).status, 402)
  assert.equal(calls, 0)
  const open = () => new WebSocket('ws://' + root + '/live?level=5&lang=en-IN', { headers })
  const denied = open()
  assert.equal(JSON.parse((await once(denied, 'message'))[0]).event, 'credits')
  assert.equal(voice, 0)
  full = false
  assert.equal((await chat()).status, 200)
  assert.equal(operations.at(-1).action, 'spend')
  fail = true
  assert.equal((await chat()).status, 502)
  assert.equal(operations.at(-1).action, 'release')
  const silent = open()
  assert.equal(JSON.parse((await once(silent, 'message'))[0]).event, 'ready')
  silent.close()
  await once(silent, 'close')
  for (let i = 0; i < 30 && operations.at(-1).action !== 'release'; i++)
    await new Promise((r) => setTimeout(r, 10))
  assert.equal(operations.at(-1).action, 'release')
  assert.equal(operations.at(-1).kind, 'call')
  const timed = open()
  const start = JSON.parse((await once(timed, 'message'))[0])
  assert.match(start.session, /^[a-f0-9-]{36}$/)
  timed.send('start 1')
  timed.send(Buffer.alloc(640))
  timed.send('end')
  await once(timed, 'message')
  timed.close()
  await once(timed, 'close')
  for (let i = 0; i < 30 && operations.at(-1).action !== 'spend'; i++)
    await new Promise((r) => setTimeout(r, 10))
  assert.equal(operations.at(-1).kind, 'call')
  assert.equal(operations.at(-1).action, 'spend')
  assert.ok(operations.at(-1).amount > 0 && operations.at(-1).amount < 5)
  const photo = (image, extra = {}) =>
    fetch('http://' + root + '/photo', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        image,
        level: 5,
        who: 2,
        text: 'What is here?',
        history: [],
        language: 'en-IN',
        ...extra,
      }),
    })
  const img = require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../../assets/room-reef.jpg'),
    'base64',
  )
  const before = operations.length
  assert.equal((await photo('https://example.org/file')).status, 415)
  assert.equal((await photo(img, { plan: true })).status, 400)
  assert.equal((await photo(img)).status, 403)
  assert.equal(operations.length, before)
  pro = true
  assert.equal((await photo(img)).status, 502)
  assert.equal(operations.at(-1).action, 'release')
  fail = false
  assert.deepEqual(await (await photo(img, { companion: 'lumi' })).json(), { reply: 'A coral reef.' })
  assert.equal(operations.at(-1).action, 'spend')
  assert.equal(operations.at(-1).kind, 'photo')
  assert.equal((await photo(img, { who: 0, companion: 'dash' })).status, 200)
  full = true
  assert.equal((await photo(img)).status, 402)
  assert.equal(operations.at(-1).kind, 'photo')
  const speech = (language) =>
    fetch('http://' + root + '/speak', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text: 'Read this message.', level: 5, who: 1, language }),
    })
  const beforeSpeech = operations.length
  assert.equal((await speech('ta-IN')).status, 400)
  assert.equal(operations.length, beforeSpeech)
  assert.equal((await speech('en-IN')).status, 402)
  assert.equal(operations.at(-1).kind, 'speech')
  assert.equal(operations.at(-1).amount, 3)
  assert.equal((await photo(img, { who: 1, companion: 'dash' })).status, 400)
  assert.equal((await photo('a'.repeat(711000))).status, 413)
})
test('a verified pro user reserves daily chat and voice without consuming free monthly or trial balances', async () => {
  const attempts = []
  let capped = false
  const service = billing(conf, async (url, opts) => {
    if (url.includes('revenuecat.com')) return Response.json({ subscriber: info() })
    const input = JSON.parse(opts.body)
    attempts.push(input)
    return Response.json({
      status: (!input.pro && input.action === 'reserve') || capped ? 'exhausted' : 'ok',
    })
  })
  const hold = await service.reserve(owner, 'call')
  assert.deepEqual(
    attempts.map((a) => a.pro),
    [true],
  )
  assert.equal(attempts[0].amount, 180)
  const token = hold.start(() => {})
  assert.equal(service.covered('other', token), false)
  assert.equal(service.covered(owner, token), true)
  await hold.settle(true)
  await hold.settle(false)
  assert.equal(attempts.length, 2)
  assert.equal(service.covered(owner, token), false)
  assert.equal((await service.reserve(owner, 'chat')).status, 200)
  assert.equal(attempts[2].pro, true)
  capped = true
  assert.equal((await service.reserve(owner, 'chat')).status, 402)
})

test('student read-aloud checks Pro and consent, and meters only once on fallback', async (t) => {
  let paid = false,
    requests = 0,
    holds = 0,
    down = false
  const server = fromEnvironment(
    {
      ...conf,
      FISH_API_KEY: 'mock',
      FISH_VOICES_ENABLED: '1',
      FISH_VOICE_LUMI: 'a'.repeat(32),
      FISH_VOICE_INKY: 'b'.repeat(32),
    },
    async (url, opts) => {
      if (url.endsWith('student_access')) return Response.json({ status: 'ok', owner })
      if (url.endsWith('student_credit_operation')) {
        if (JSON.parse(opts.body).action === 'reserve') holds++
        return Response.json({ status: 'ok' })
      }
      if (url.includes('revenuecat.com')) {
        const subscriber = info()
        if (!paid) subscriber.entitlements = {}
        return Response.json({ subscriber })
      }
      if (url.includes('fish.audio')) {
        requests++
        if (down) return new Response(null, { status: 429 })
      }
      return new Response(new Uint8Array(6500), { headers: { 'content-type': 'audio/pcm' } })
    },
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const play = async (extra) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/speak', {
      method: 'POST',
      headers: { Authorization: 'Bearer a.b.c', 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 5, who: 2, language: 'en-IN', text: 'Hello!', ...extra }),
    })
    await r.arrayBuffer()
    return [r.status, r.headers.get('x-nibloft-voice')]
  }
  assert.deepEqual(await play({}), [200, null])
  assert.deepEqual(await play({ studio: true, companion: 'lumi' }), [403, null])
  assert.equal(requests, 0)
  paid = true
  assert.deepEqual(await play({ studio: true, companion: 'lumi' }), [200, 'studio'])
  down = true
  assert.deepEqual(await play({ studio: true }), [200, null])
  assert.equal(requests, 2)
  assert.equal(holds, 4)
})
