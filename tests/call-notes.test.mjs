import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  callNotebook,
  callExcerpts,
  openingFor,
  storeCall,
  findCall,
  safeNote,
} from '../src/services/callNotes.ts'
import { emptyBook, readBook, remember, bookKey } from '../src/services/recall.ts'
import { initial } from '../src/model.ts'
import { ask, registerStudentToken, setAccessCode } from '../src/services/api.ts'
const now = Date.now()
const note = {
  text: 'My dog Mango loves playing with a ball.',
  reply: 'Does he have a favourite ball?',
  at: now,
  call: true,
}
test('one exchange survives small talk, while action confirmations and assistant-only text stay out', () => {
  const book = callNotebook()
  book.reply('Welcome back!')
  book.hear('I want to learn piano.', false, false, now - 1)
  book.reply('Have you tried scales?')
  book.hear(note.text, false, false, now)
  book.reply(note.reply)
  book.hear('Please remind me to stretch in five minutes.', true, false, now + 1)
  book.reply('This must never be attached')
  book.hear('Thank you!', false, false, now + 2)
  book.reply('Goodbye')
  assert.deepEqual(book.finish(), note)
  assert.equal(book.finish(), undefined)
})
test('sensitive content, distress, listening, deletion and explicit privacy requests are respected', () => {
  for (const text of [
    'My OTP is 123456',
    'My password is bananas',
    'I feel very sad',
    'My home address is here',
    'My access code is test',
    'What did we discuss last time?',
  ]) {
    const n = callNotebook()
    n.hear(text, false, false, now)
    n.reply('I hear you')
    assert.equal(n.finish(), undefined, text)
  }
  for (const text of ["Don't save this", 'Please do not record this', 'Forget everything', 'याद मत रखना']) {
    const n = callNotebook()
    n.hear(note.text, false, false, now)
    n.hear(text, true, false, now)
    n.hear(note.text, false, false, now)
    assert.equal(n.finish(), undefined)
  }
  const n = callNotebook()
  n.hear(note.text, false, true, now)
  assert.equal(n.finish(), undefined)
  const cleared = callNotebook()
  cleared.hear(note.text, false, false, now)
  cleared.discard()
  assert.equal(cleared.finish(), undefined)
  assert.equal(safeNote('x'.repeat(181)), false)
})
test('secure book migration, size cap and expiry also apply to voice entries', () => {
  const original = remember(emptyBook, 'I study biology', now - 2)
  assert.equal(original.calls, undefined)
  const stored = storeCall({ ...original, calls: true }, note, now)
  const restored = readBook(JSON.stringify(stored), now)
  assert.equal(restored.calls, true)
  assert.deepEqual(findCall(restored, now), note)
  assert.equal(findCall(original, now), undefined)
  assert.equal(findCall(restored, now, now - 1), undefined)
  assert.equal(findCall(restored, now + 30 * 86400000), undefined)
  assert.equal(restored.entries[1].text, 'I study biology')
  assert.equal(storeCall(restored, { ...note, text: 'My password is bananas' }, now + 1), restored)
  let book = restored
  for (let i = 1; i <= 15; i++)
    book = storeCall(book, { ...note, text: 'मैं संगीत सीख रहा हूँ।' + 'प'.repeat(100) + i }, now + i)
  assert.ok(Buffer.byteLength(JSON.stringify(book)) <= 1900)
  assert.ok(book.entries.length <= 8)
  const profile = { ...initial, ready: true, level: 5 }
  assert.notEqual(bookKey(profile), bookKey({ ...profile, who: 2 }))
  assert.notEqual(bookKey(profile), bookKey({ ...profile, lang: 2 }))
  assert.equal(bookKey({ ...profile, level: 3 }), '')
})
test('the exact selected note is previewed and only two bounded excerpts can go to Sarvam', async (t) => {
  assert.equal(openingFor({ ...note, call: false }, 1), undefined)
  assert.match(openingFor(note, 1), /Mango/)
  assert.match(openingFor(note, 2), /आप/)
  assert.match(openingFor(note, 3), /Aap/)
  assert.deepEqual(callExcerpts({ ...note, reply: 'My password is test' }), [])
  assert.deepEqual(callExcerpts({ ...note, call: false }), [])
  const context = callExcerpts({ ...note, reply: 'a'.repeat(180) })
  assert.equal(context.length, 2)
  assert.ok(context.every((s) => s.length <= 180))
  const sent = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    sent.push(JSON.parse(init.body))
    return Response.json({ reply: 'Mango' })
  })
  registerStudentToken(async () => 'test')
  setAccessCode('student:mock')
  for (const [quiet, memories] of [
    [false, undefined],
    [false, context],
    [true, context],
  ])
    await ask(
      { who: 2, language: 'en-IN', level: 5 },
      'What is his name?',
      [],
      quiet,
      'Sarvam',
      new AbortController().signal,
      memories,
    )
  assert.equal(sent[0].memories, undefined)
  assert.deepEqual(sent[1].memories, context)
  assert.equal(sent[2].memories, undefined)
  assert.equal(sent[1].localTime, undefined)
})
