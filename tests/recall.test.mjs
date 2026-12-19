import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  bookKey,
  canKeep,
  isPersonal,
  explicitMemory,
  emptyBook,
  readBook,
  remember,
  matchMemories,
  recallQuery,
  checkIn,
  followPrompt,
  nextStep,
} from '../src/services/recall.ts'
import { initial, intentOf } from '../src/model.ts'
import { agentReply, registerStudentToken, setAccessCode } from '../src/services/api.ts'

const now = +new Date(2026, 11, 15, 12)
const day = 86400000
const adult = { ...initial, ready: true, level: 5 }
test('Recall is opt-in, partitioned by adult stage, language and companion', () => {
  assert.deepEqual(readBook(null, now), { auto: false, prompts: false, entries: [] })
  for (let level = 0; level < 5; level++) assert.equal(bookKey({ ...adult, level }), '')
  assert.equal(bookKey({ ...adult, ready: false }), '')
  assert.equal(
    new Set(
      [adult, { ...adult, who: 0 }, { ...adult, who: 2 }, { ...adult, lang: 2 }, { ...adult, level: 7 }].map(
        bookKey,
      ),
    ).size,
    5,
  )
  const copy = JSON.parse(readFileSync('src/data/memory-copy.json', 'utf8'))
  for (const [code] of JSON.parse(readFileSync('src/data/languages.json', 'utf8')).slice(1))
    assert.equal(copy[code.split('-')[0]].length, 3)
})
test('Listening, sensitive details, distress, and direct recall queries are excluded', () => {
  for (const text of [
    'My password is test',
    'I am very sad',
    'I want to die',
    'My OTP is 4822',
    'my email is a@example.com',
    'do not remember this',
    'my phone is 8675309',
    'What do you remember?',
  ])
    assert.equal(canKeep(text, intentOf(text), false), false, text)
  assert.equal(canKeep('I play football', '', true), false)
  assert.equal(isPersonal('I have an interview tomorrow.'), true)
  assert.equal(isPersonal('मुझे किताबें पसंद हैं'), true)
  assert.equal(isPersonal('I like it?'), false)
  assert.equal(explicitMemory('Remember that I play football'), 'I play football')
  assert.equal(recallQuery("What's my favourite colour?"), true)
})
test('Reading back secure storage keeps the newest correction, rejects stale data and bounds bytes', () => {
  let book = remember(emptyBook, 'My favourite colour is red', now - 10)
  book = remember(book, 'My favourite colour is green', now)
  assert.deepEqual(readBook(JSON.stringify(book), now).entries, [
    { text: 'My favourite colour is green', at: now },
  ])
  assert.equal(readBook(JSON.stringify(book), now + 30 * day).entries.length, 0)
  assert.throws(() => readBook('{', now))
  for (let i = 0; i < 20; i++) book = remember(book, 'I study ' + i, now + i + 1)
  assert.equal(book.entries.length, 8)
  for (let i = 0; i < 6; i++) book = remember(book, '汉'.repeat(170) + i, now + i + 30)
  assert.ok(Buffer.byteLength(JSON.stringify(book)) <= 1900)
  assert.equal(book.entries[0].text.at(-1), '5')
})
test('Recall is relevant, supports focused continuations and returns at most two entries', () => {
  const entries = [
    { text: 'I am learning guitar', at: 1 },
    { text: 'I like hiking', at: 2 },
    { text: 'My dog is Bruno', at: 3 },
  ]
  assert.equal(matchMemories(entries, 'What is my dog called?')[0].at, 3)
  assert.equal(matchMemories(entries, 'what should I do this weekend?')[0].at, 2)
  assert.equal(matchMemories(entries, 'How do I boil water?').length, 0)
  assert.equal(matchMemories(entries, 'What do you remember about me?').length, 2)
  assert.equal(matchMemories(entries, 'Tell me more', 2)[0].at, 2)
  assert.equal(matchMemories(entries, 'guitar hiking dog').length, 2)
})
test('Follow-ups prioritise an upcoming goal, respect dismissal and change next day', () => {
  let book = remember(emptyBook, 'My interview is tomorrow', now - 1)
  book = remember(book, 'I like hiking', now)
  assert.equal(checkIn(book, now), undefined)
  book.prompts = true
  const item = checkIn(book, now)
  assert.match(item.text, /interview/)
  assert.match(
    nextStep(item, 1, 1, (x) => x, now),
    /30 seconds/,
  )
  book.dismissed = now
  assert.equal(checkIn(book, now + 60000), undefined)
  assert.ok(checkIn(book, now + day))
  assert.notEqual(
    followPrompt(item, 2, 1, (x) => x, now),
    followPrompt(item, 2, 1, (x) => x, now + day),
  )
  assert.equal(checkIn(book, now + 8 * day), undefined)
})
test('The API omits memory in listen mode and when no sharing is requested', async (t) => {
  const sent = []
  const fetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = fetch
    setAccessCode('')
  })
  registerStudentToken(async () => 'test')
  setAccessCode('student:mock')
  globalThis.fetch = async (url, opts) => {
    sent.push(JSON.parse(opts.body))
    return Response.json({ reply: 'ok' })
  }
  const call = (listen, items) =>
    agentReply(
      { level: 5, who: 1, language: 'en-IN' },
      'Hello',
      [],
      listen,
      'Sarvam',
      new AbortController().signal,
      '2026-12-15T11:00',
      false,
      items,
    )
  await call(true, ['a'])
  await call(false)
  await call(false, ['a', 'b', 'c'])
  assert.deepEqual(
    sent.map((s) => s.memories),
    [undefined, undefined, ['a', 'b']],
  )
})
