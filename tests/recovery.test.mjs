import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  chatFailure,
  recoverText,
  unfinished,
  connectionIssue,
  interruptedReview,
  boundedReply,
} from '../src/services/recovery.ts'
import { actionReply } from '../src/services/actionReply.ts'

test('intentional stop, connection loss, refusal and timeout are distinct', () => {
  assert.equal(chatFailure(true, true, 'connection'), 'stopped')
  assert.equal(chatFailure(false, true, 'connection'), 'timeout')
  assert.equal(chatFailure(false, false, 'connection'), 'network')
  assert.equal(chatFailure(false, false, 'access'), 'access')
  assert.equal(chatFailure(false, false, 'guardrail'), 'edit')
})
test('editing a missed request preserves a newer draft without duplication', () => {
  const original = 'How do I prepare for my interview?'
  const newer = 'What about the introduction?'
  const edited = recoverText(newer, original)
  assert.deepEqual(edited, { draft: original, other: newer })
  assert.deepEqual(recoverText(edited.draft, edited.other), { draft: newer, other: original })
  assert.equal(recoverText(original, original).other, '')
  assert.equal(recoverText('', original).draft, original)
})
test('hung generation times out once even if its transport ignores abort', async () => {
  let signal,
    late,
    attempts = 0
  const reply = boundedReply(
    new AbortController().signal,
    (s) => {
      signal = s
      attempts++
      return new Promise((resolve) => {
        late = resolve
      })
    },
    5,
  )
  await assert.rejects(reply, /timeout/)
  assert.ok(signal.aborted)
  late('late answer')
  await assert.rejects(reply, /timeout/)
  assert.equal(attempts, 1)
})
test('stop cancels foreground work immediately and clears the deadline', async () => {
  const session = new AbortController()
  const reply = boundedReply(session.signal, () => new Promise(() => {}))
  session.abort()
  await assert.rejects(reply, /cancelled/)
  await assert.rejects(
    boundedReply(session.signal, () => assert.fail('started after cancel')),
    /cancelled/,
  )
  const current = new AbortController()
  assert.equal(await boundedReply(current.signal, async () => 42), 42)
  assert.equal(current.signal.aborted, false)
})
test('resume only proposes outstanding drafts from this run', () => {
  const one = { run: 'a', result: 'done earlier' },
    two = { run: 'a', done: true },
    three = { run: 'a' },
    four = { run: 'b' }
  const tasks = [one, two, three, four]
  assert.deepEqual(unfinished(tasks, 'a'), [three])
  three.result = 'another draft'
  assert.deepEqual(unfinished(tasks, 'a'), [])
  assert.equal(one.result, 'done earlier')
})
test('an interrupted write is never presented as a cancellation or a success', () => {
  assert.equal(interruptedReview(false, false), undefined)
  assert.equal(interruptedReview(false, true), 'dismissed')
  for (const confirmed of [true, false]) assert.equal(interruptedReview(true, confirmed), 'unknown')
  const text = actionReply(
    {
      type: 'tool',
      key: 'connected',
      status: interruptedReview(true, true),
      activity: [
        { state: 'done', receipt: 'slides', source: 'slides', at: 1 },
        { state: 'issue', source: 'slack', at: 2 },
      ],
    },
    (key) => key,
    1,
  )
  assert.match(text, /created.*presentation/)
  assert.match(text, /Check the app before retrying/)
  assert.doesNotMatch(text, /posted|cancelled/)
})
test('provider errors have safe messages and never echo raw error text', () => {
  assert.equal(connectionIssue('expired'), 'Sign-in expired')
  assert.equal(connectionIssue('cancelled'), 'Sign-in cancelled')
  assert.equal(connectionIssue('membership'), 'Invite Nibloft to this channel')
  assert.equal(connectionIssue('stale'), 'Read again')
  assert.equal(connectionIssue('unavailable'), 'No readable text')
  assert.equal(connectionIssue('private error payload'), 'Couldn’t connect. Try again.')
})
test('all language choices include every recovery label', () => {
  const json = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url)))
  const copy = json('recovery-copy')
  assert.equal(copy.length, lastLanguageSlot)
  for (const row of copy) {
    assert.equal(row.length, copy[0].length)
    assert.ok(row.every((x) => x.trim()))
  }
})
