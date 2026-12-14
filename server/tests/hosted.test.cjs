const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { fromEnvironment } = require('../index.cjs')
const token = 't'.repeat(32)
const env = { NIBLOFT_HOSTED: '1', SARVAM_API_KEY: 'fake', NIBLOFT_ACCESS_TOKEN: token }

test('hosted API fails closed and keeps the legacy socket local', async (t) => {
  for (const value of [undefined, '', 'weak']) {
    assert.throws(() => fromEnvironment({ ...env, NIBLOFT_ACCESS_TOKEN: value }))
  }
  let count = 0
  const app = fromEnvironment(env, async () => {
    count++
    return Response.json({ choices: [{ message: { content: 'Hi!' } }] })
  })
  assert.equal(app.listenerCount('upgrade'), 0)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const url = 'http://127.0.0.1:' + app.address().port
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }
  const body = JSON.stringify({
    language: 'en-IN',
    level: 5,
    who: 0,
    text: 'Hi!',
    history: Array(10).fill('z'.repeat(3000)),
  })
  assert.deepEqual(await (await fetch(url + '/ready')).json(), { service: 'nibloft' })
  for (const path of ['/health', '/agent-session', '/speak', '/chat', '/transcribe']) {
    for (const authorization of ['', 'Bearer ' + 'x'.repeat(32)]) {
      const res = await fetch(url + path, {
        method: 'POST',
        body,
        headers: { ...headers, Authorization: authorization },
      })
      assert.equal(res.status, 401)
    }
  }
  assert.equal(count, 0)
  const res = await fetch(url + '/chat', { method: 'POST', body, headers })
  assert.equal(res.status, 200)
  assert.equal((await res.json()).reply, 'Hi!')
  assert.equal(count, 1)
  for (let i = 1; i < 60; i++) assert.equal((await fetch(url + '/health', { headers })).status, 200)
  assert.equal((await fetch(url + '/chat', { method: 'POST', body, headers })).status, 429)
  assert.equal(count, 1)
})
