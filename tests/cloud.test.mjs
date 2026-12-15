import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createCloud, credentials, formatKey, decodeNote } from '../src/services/cloud.ts'
import { canKeep } from '../src/services/recall.ts'

const file = (name) =>
  JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
test('cloud controls cover every selectable language', () => {
  const copy = file('cloud-copy')
  assert.equal(copy.length, file('languages').length - 1)
  for (const row of copy) {
    assert.equal(row.length, 6)
    assert.ok(row.every((s) => s.trim()))
  }
})
test('generated keys are portable, never used as a memory and contain a separate password', () => {
  const key = formatKey(randomBytes(32))
  const login = credentials(key)
  assert.deepEqual(credentials(key.toLowerCase().replaceAll('-', ' ')), login)
  assert.equal(login.password.length, 22)
  assert.equal(login.email.includes(login.password.toLowerCase()), false)
  assert.throws(() => credentials(key.slice(1)))
  assert.throws(() => formatKey(randomBytes(2)))
  assert.equal(canKeep('Remember ' + key, '', false), false)
})
const chat = { at: 42, body: 'I like cycling', voice: false, reply: null, score: 0.92 }
const call = { at: 43, body: 'I play piano', voice: true, reply: 'What are you learning?', score: 0.99 }
test('long-term notes bypass the device TTL but retain content checks', () => {
  assert.deepEqual(decodeNote(call), [{ at: 43, text: call.body, call: true, reply: call.reply }])
  for (const row of [
    { ...chat, reply: call.reply },
    { ...call, reply: 'My password is hello' },
    { ...chat, body: 123 },
    { ...chat, at: -1 },
    { ...chat, body: 'a'.repeat(181) },
  ])
    assert.deepEqual(decodeNote(row), [])
})
test('refresh rotates once, stale accounts cannot read, and the model only sees relevant chat notes', async (t) => {
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  let stored = 'first',
    rotations = 0
  const client = createCloud({
    read: async () => stored,
    write: async (value) => {
      stored = value
    },
  })
  const session = { user: { id: 'owner' }, access_token: 'short', refresh_token: 'second', expires_in: 3600 }
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push(url)
    if (url.endsWith('grant_type=refresh_token')) {
      rotations++
      assert.deepEqual(JSON.parse(options.body), { refresh_token: 'first' })
      return Response.json(session)
    }
    assert.equal(options.headers.Authorization, 'Bearer short')
    if (url.endsWith('/functions/v1/memory')) {
      const data = JSON.parse(options.body)
      assert.equal(data.scope, '5.1.0')
      assert.equal(data.owner_id, undefined)
      return Response.json([chat, call, { ...chat, at: 45, score: 0.32 }])
    }
    return Response.json([])
  }
  assert.deepEqual(await Promise.all([client.restore(), client.restore()]), ['owner', 'owner'])
  assert.equal(rotations, 1)
  assert.equal(stored, 'second')
  assert.throws(() => client.notebook('owner', '4.1.0'))
  assert.throws(() => client.notebook('owner', '5.1.0&other'))
  await assert.rejects(client.notebook('unrelated', '5.1.0').list())
  const book = client.notebook('owner', '5.1.0')
  await assert.rejects(book.save({ text: 'my password is pizza', at: 42 }))
  assert.equal(calls.length, 1)
  assert.deepEqual(await book.search('what sport?', true), decodeNote(chat))
  assert.equal((await book.search('what sport?')).length, 3)
  await book.remove(43)
  assert.ok(calls.at(-1).endsWith('scope=eq.5.1.0&at=eq.43'))
  await client.disconnect()
  assert.equal(stored, null)
  await assert.rejects(book.list())
})
