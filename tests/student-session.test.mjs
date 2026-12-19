import test from 'node:test'
import assert from 'node:assert/strict'
import { createStudentSession, studentMarker } from '../src/services/studentSession.ts'
const owner = '00000000-0000-4000-8000-000000000001',
  other = owner.slice(0, -1) + '2'
const login = { owner, email: 'example@example.org', refresh: 'rotate', access: 'short-lived', expires: 3600 }
test('student sessions store no access token, rotate once in parallel, and lock on logout', async () => {
  let record = null,
    calls = 0
  const loggedOut = []
  const open = () =>
    createStudentSession(
      'example',
      { read: async () => record, write: async (value) => (record = value) },
      async (value) => {
        calls++
        assert.equal(value, 'rotate')
        return { ...login, access: 'new', refresh: 'new-refresh' }
      },
      async (value) => loggedOut.push(value),
    )
  const first = open(),
    marker = await first.accept(login)
  assert.ok(!record.includes('short-lived'))
  assert.equal(await first.token(marker), 'short-lived')
  const second = open()
  assert.deepEqual(await Promise.all([second.token(marker), second.token(marker)]), ['new', 'new'])
  assert.equal(calls, 1)
  await assert.rejects(second.token(studentMarker(other)), /access/)
  await second.close()
  assert.deepEqual(loggedOut, ['new'])
  assert.deepEqual(JSON.parse(record), { origin: 'example', owner })
  await assert.rejects(second.token(marker), /access/)
  await assert.rejects(second.accept({ ...login, owner: other }), /different/)
  assert.equal((await second.read()).owner, owner)
  await second.close(true)
  assert.equal(record, null)
})
test('failed rotation cannot silently switch accounts or discard the saved session', async () => {
  let record = null
  const client = createStudentSession(
    'example',
    { read: async () => record, write: async (value) => (record = value) },
    async () => ({ ...login, owner: other }),
    async () => {},
  )
  const marker = await client.accept({ ...login, expires: 10 })
  await assert.rejects(client.token(marker), /different/)
  assert.equal(JSON.parse(record).owner, owner)
})
test('corrupt ownership stays locked until an explicit reset', async () => {
  let raw = '{'
  const client = createStudentSession(
    'example',
    { read: async () => raw, write: async (v) => (raw = v) },
    async () => login,
    async () => {},
  )
  await assert.rejects(client.read())
  await assert.rejects(client.close())
  assert.equal(raw, '{')
  await client.close(true)
  assert.equal(raw, null)
})

test('hosted requests reject preview credentials by default and resolve only the student marker', async (t) => {
  const before = process.env.EXPO_PUBLIC_STUDENT_ONLY
  delete process.env.EXPO_PUBLIC_STUDENT_ONLY
  t.after(() => {
    if (before !== undefined) process.env.EXPO_PUBLIC_STUDENT_ONLY = before
  })
  const api = await import('../src/services/api.ts')
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls++
    assert.equal(opts.headers.Authorization, 'Bearer rotated-access')
    assert.ok(!String(url).includes('rotated-access'))
    return Response.json({ service: 'nibloft', regional: true })
  })
  api.registerStudentToken(async (marker) => {
    assert.equal(marker, studentMarker(owner))
    return 'rotated-access'
  })
  const signal = new AbortController().signal
  await assert.rejects(api.checkProvider('Sarvam', signal, 'legacy'), /access/)
  assert.equal(calls, 0)
  assert.equal(await api.checkProvider('Sarvam', signal, studentMarker(owner)), true)
  assert.equal(calls, 1)
})
