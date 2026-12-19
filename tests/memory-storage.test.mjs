import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  visibleNotes,
  withoutVisible,
  remoteKind,
  inCloud,
  readLocations,
} from '../src/services/memoryStorage.ts'
import { createCloud } from '../src/services/cloud.ts'

const local = [
  { at: 2, text: 'Local chat' },
  { at: 1, call: true, text: 'Local call' },
]
const remote = [
  { at: 4, text: 'Cloud chat' },
  { at: 3, call: true, text: 'Cloud call' },
]
test('chat and call storage can change independently without moving notes', () => {
  for (const [chat, calls, expected] of [
    [true, true, [4, 3]],
    [true, false, [4, 1]],
    [false, true, [3, 2]],
    [false, false, [2, 1]],
  ]) {
    const location = readLocations(JSON.stringify({ chat, calls }))
    assert.deepEqual(
      visibleNotes(location, local, [], remote).map((item) => item.at),
      expected,
    )
    assert.deepEqual(
      withoutVisible(local, location, false).map((e) => e.at),
      local.filter((e) => !expected.includes(e.at)).map((e) => e.at),
    )
    assert.deepEqual(
      withoutVisible(remote, location, true).map((e) => e.at),
      remote.filter((e) => !expected.includes(e.at)).map((e) => e.at),
    )
    assert.equal(inCloud(local[0], location), chat)
    assert.equal(inCloud(local[1], location), calls)
  }
  assert.deepEqual(readLocations(null), { chat: true, calls: true })
  assert.throws(() => readLocations('{"chat":1,"calls":true}'))
  assert.throws(() => remoteKind({ chat: false, calls: false }))
})
test('hidden outbox notes stay separate from visible local notes and duplicates are suppressed', () => {
  const location = { chat: false, calls: true }
  assert.deepEqual(visibleNotes(location, local, remote, remote), [remote[1], local[0]])
  assert.deepEqual(withoutVisible(remote, location, true, 2), remote)
  assert.deepEqual(withoutVisible(remote, location, true, 3), [remote[0]])
})
test('a cached namespace opens offline and cloud fetch and delete use the selected kind', async (t) => {
  const owner = '00000000-0000-4000-8000-111111111111'
  const client = createCloud({
    read: async () => JSON.stringify({ token: 'refresh', owner }),
    write: async () => {},
  })
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push([new URL(url), options.method])
    if (url.includes('grant_type'))
      return Response.json({
        access_token: 'one',
        refresh_token: 'two',
        user: { id: owner },
        expires_in: 3600,
      })
    return Response.json([])
  })
  assert.equal(await client.cachedOwner(), owner)
  assert.equal(requests.length, 0)
  const api = client.notebook(owner, '5.1.0')
  for (const voice of [true, false]) {
    const kind = remoteKind({ chat: !voice, calls: voice })
    await api.list(kind)
    await api.remove(undefined, kind)
    const last = requests.slice(-2)
    assert.deepEqual(
      last.map(([, method]) => method),
      ['GET', 'DELETE'],
    )
    for (const [url] of last) {
      assert.equal(url.searchParams.get('voice'), 'eq.' + voice)
      assert.equal(url.searchParams.get('scope'), 'eq.5.1.0')
    }
  }
})
test('all languages have both labels and both destinations', () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
  const copy = read('storage-copy')
  assert.equal(copy.length, lastLanguageSlot)
  for (const row of copy) {
    assert.equal(row.length, 6)
    assert.ok(row.every((v) => v.trim()))
  }
})
