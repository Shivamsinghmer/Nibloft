import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeProfile, initial, recentChat } from '../src/model.ts'
import { personalCheckIn } from '../src/services/personalCheckIn.ts'
import { continuedMemory, emptyBook, followPrompt } from '../src/services/recall.ts'
import { taskProposal, matchesTask } from '../src/services/taskFollowUp.ts'

const now = +new Date(2026, 11, 17, 12)
const day = 86400000
const scope = 'a'.repeat(64)
const chat = { text: 'I have a biology exam tomorrow', at: now - 1000 }
const voice = {
  text: 'I have a guitar recital tomorrow',
  at: now - day,
  call: true,
  reply: 'Try biology exam revision',
}
const book = { ...emptyBook, prompts: true, entries: [chat, voice] }
const recital = {
  id: '1',
  name: 'Prepare guitar recital',
  due: now + 3600000,
  alarm: 'a',
  plannerScope: scope,
  done: false,
}
const exam = { ...recital, id: '2', name: 'Revise biology exam', due: now + day }
const suggest = (tasks, entries = [voice]) => personalCheckIn({ ...book, entries }, tasks, scope, now)

test('the nearest matching task takes priority over the newest conversation', () => {
  const first = personalCheckIn(book, [exam, recital], scope, now)
  assert.equal(first.task, recital)
  assert.equal(first.note, voice)
  assert.equal(personalCheckIn(book, [exam, { ...recital, done: true }], scope, now).note, chat)
  assert.equal(suggest([exam]).task, undefined)
  assert.equal(suggest([exam]).note, voice)
  assert.match(
    followPrompt(voice, 1, 1, (s) => s, now, true),
    /chapter/,
  )
})

test('check-ins are opt-in, dismissible for today and limited to the current profile', () => {
  assert.equal(personalCheckIn({ ...book, prompts: false }, [recital], scope, now), undefined)
  const dismissed = { ...book, dismissed: now }
  assert.equal(personalCheckIn(dismissed, [recital], scope, now + 1), undefined)
  assert.equal(personalCheckIn(dismissed, [recital], scope, now, voice.at).task, recital)
  assert.equal(personalCheckIn(dismissed, [recital], scope, now, chat.at), undefined)
  assert.ok(personalCheckIn(dismissed, [exam], scope, now + day))
  assert.equal(personalCheckIn(book, [recital], 'b'.repeat(64), now).task, undefined)
  assert.equal(suggest([{ ...recital, plannerScope: undefined }]).task, undefined)
  const saved = decodeProfile(
    JSON.stringify({ prefs: initial, tasks: [recital, { ...exam, plannerScope: 'invalid' }] }),
  )
  assert.equal(saved.tasks[0].plannerScope, scope)
  assert.equal(saved.tasks[1].plannerScope, undefined)
})

test('no automatic task link for ambiguous, finished, distant or sensitive topics', () => {
  assert.equal(suggest([recital, { ...recital, id: 'dup' }]), undefined)
  assert.equal(suggest([{ ...recital, done: true }]), undefined)
  assert.equal(suggest([{ ...recital, due: now + 3 * day }]), undefined)
  assert.equal(suggest([{ ...recital, due: now - 2 * day }]), undefined)
  assert.equal(suggest([{ ...recital, daily: true }]).task, undefined)
  assert.equal(suggest([{ ...recital, name: 'Email guitar recital password' }]).task, undefined)
  assert.equal(suggest([recital], [{ ...voice, text: 'My password is guitar recital' }]), undefined)
  assert.equal(suggest([recital], [{ ...voice, at: now - 7 * day }]), undefined)
  assert.equal(suggest([recital], [{ ...voice, at: now + 1 }]), undefined)
  assert.equal(suggest([recital], [{ ...voice, text: 'I like guitar lessons' }]).task, undefined)
  assert.equal(
    suggest([{ ...recital, name: 'Finish homework' }], [{ ...voice, text: 'I want to finish homework' }])
      .task,
    undefined,
  )
})

test('check-in controls only propose actions and do not copy notes or replies into the proposal', () => {
  const { task } = suggest([recital])
  for (const key of ['complete', 'reschedule']) {
    const action = taskProposal(task, key)
    assert.equal(action.status, undefined)
    assert.equal(action.key, key)
    assert.ok(matchesTask(action, recital))
    assert.equal(matchesTask(action, { ...recital, done: true }), false)
    assert.ok(!JSON.stringify(action).includes(voice.text))
    assert.ok(!JSON.stringify(action).includes(voice.reply))
  }
})

test('a short continuation refers only to the last recalled note while still visible', () => {
  for (const text of ["What's next?", 'Tell me more about that', 'आगे', 'Aur batao']) {
    assert.equal(continuedMemory(book.entries, text, voice.at), voice)
  }
  assert.equal(continuedMemory(book.entries, 'What next?', voice.at, chat.at), undefined)
  assert.equal(continuedMemory([chat], 'What next?', voice.at), undefined)
  assert.equal(continuedMemory(book.entries, 'What next?'), undefined)
  assert.equal(continuedMemory(book.entries, 'Send it on Slack', voice.at), undefined)
  assert.deepEqual(
    recentChat([
      { mine: true, text: 'My last call' },
      { mine: false, text: voice.text, memoryAt: voice.at, recalled: true },
    ]),
    [],
  )
})
