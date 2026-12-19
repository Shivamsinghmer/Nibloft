import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createCloud, credentials, formatKey, decodeNote } from '../src/services/cloud.ts'
import { canKeep, readBook, isPersonal } from '../src/services/recall.ts'

const file = (name) =>
  JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
test('cloud controls cover every selectable language', () => {
  const copy = file('cloud-copy')
  assert.equal(file('key-labels').length, copy.length)
  assert.equal(copy.length, lastLanguageSlot)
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
  assert.deepEqual(JSON.parse(stored), { off: true })
  await assert.rejects(book.list())
})

test('new cloud books default to automatic notes, with no changes to device-only or saved preferences', () => {
  assert.equal(readBook(null, 1).auto, false)
  assert.equal(readBook(null, 1).calls, undefined)
  assert.equal(isPersonal('I train for marathons most mornings'), true)
  const defaults = readBook(null, 1, true)
  assert.equal(defaults.auto, true)
  assert.equal(defaults.calls, true)
  assert.equal(defaults.prompts, false)
  const disabled = readBook(JSON.stringify({ auto: false, entries: [] }), 1, true)
  assert.equal(disabled.auto, false)
  assert.equal(disabled.calls, undefined)
})

test('automatic activation reuses one secure key after a lost response and honors sign-out', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const code = formatKey(randomBytes(32))
  let generated = 0,
    stored = null
  const generate = async () => {
    generated++
    return code
  }
  const device = () =>
    createCloud({
      read: async () => stored,
      write: async (value) => {
        stored = value
      },
    })
  const paths = []
  globalThis.fetch = async (url, options) => {
    const path = url.split('/auth/v1/')[1]
    paths.push(path)
    if (path === 'signup') {
      assert.equal(JSON.parse(stored).code, code)
      throw Error('lost response')
    }
    if (path === 'token?grant_type=password') assert.deepEqual(JSON.parse(options.body), credentials(code))
    return Response.json({
      user: { id: 'alice' },
      access_token: 'short',
      refresh_token: 'long',
      expires_in: 3600,
    })
  }
  await assert.rejects(device().automatic(generate), /lost response/)
  const client = device()
  assert.deepEqual(await Promise.all([client.automatic(generate), client.automatic(generate)]), [
    'alice',
    'alice',
  ])
  const restarted = device()
  assert.equal(await restarted.automatic(generate), 'alice')
  assert.equal(await restarted.reveal('alice'), code)
  assert.equal(await restarted.reveal('another'), undefined)
  await restarted.disconnect()
  assert.equal(await restarted.reveal('alice'), undefined)
  assert.equal(await device().automatic(generate), '')
  assert.equal(generated, 1)
  assert.deepEqual(paths, [
    'signup',
    'token?grant_type=password',
    'token?grant_type=refresh_token',
    'logout?scope=local',
  ])
})
