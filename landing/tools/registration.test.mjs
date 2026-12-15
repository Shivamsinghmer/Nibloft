import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { waitlist } from '../waitlist.mjs'

async function run(t, register = async () => {}) {
  const api = waitlist({ register, close() {} })
  const server = createServer((req, res) => api.handle(req, res, () => res.writeHead(404).end()))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    api.close()
  })
  return (email, params = {}, opts = {}) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/waitlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, ...params }),
      ...opts,
    })
}

test('Normalizes registrations without exposing membership or passing raw URLs', async (t) => {
  const rows = []
  const request = await run(t, (...args) => rows.push(args))
  const response = await request(' Reader+ink@Example.org ', { form: 'hero', source: 'Social_X' })
  assert.equal(response.status, 200)
  assert.deepEqual(
    await response.json(),
    await (
      await request('reader+ink@example.org', { form: 'loft', source: 'https://test.org/private' })
    ).json(),
  )
  await request('spam@example.org', { company: 'bot' })
  assert.deepEqual(rows, [
    ['reader+ink@example.org', 'hero', 'social_x'],
    ['reader+ink@example.org', 'loft', null],
  ])
})
test('A failed Supabase request cannot produce a successful signup', async (t) => {
  const request = await run(t, async () => {
    throw Error('offline')
  })
  const result = await request('reader@example.org')
  assert.equal(result.status, 503)
  assert.deepEqual(await result.json(), { ok: false })
})

test('The public route cannot read registrations and validates input', async (t) => {
  const request = await run(t)
  for (const example of [
    '',
    'wrong@host',
    'two@@host.com',
    'has space@a.org',
    'name@.org',
    '..@x.org',
    'a@x.org\ninvalid',
    null,
    123,
  ])
    assert.equal((await request(example)).status, 400)
  assert.equal((await request('a@x.org', {}, { method: 'GET', body: undefined })).status, 405)
  assert.equal((await request('a@x.org', {}, { headers: { 'Content-Type': 'text/plain' } })).status, 415)
  assert.equal(
    (
      await request(
        'a@x.org',
        {},
        { headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' } },
      )
    ).status,
    403,
  )
  assert.equal((await request('x'.repeat(2100))).status, 413)
})
test('Rate limit applies even to repeated valid submissions', async (t) => {
  const request = await run(t)
  for (let i = 0; i < 15; i++) assert.equal((await request('test@example.org')).status, 200)
  assert.equal((await request('test@example.org')).status, 429)
})
