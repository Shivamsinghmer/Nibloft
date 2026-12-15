import test from 'node:test'
import assert from 'node:assert/strict'
import { chatTool, permitted, groups } from '../src/services/chatTools.ts'
import { parseAction, localAction, runPlan } from '../src/services/actions.ts'
const tasks = Object.freeze([
  Object.freeze({ id: 'one', name: 'Buy milk', done: false, alarm: 'a' }),
  { id: 'two', name: 'Study', done: true },
])
const route = (text, items = tasks, level = 5) => chatTool(text, level, items, (s) => s, 'Morning briefing')
test('briefing requests preview local time and never reinterpret invalid clocks', () => {
  assert.equal(route('Can you please set my morning briefing for 7:30 am?').minute, 450)
  assert.equal(route('move my briefing to 11:51').minute, 711)
  for (const clock of ['12 am', '7 pm', '3:45', '7:60', '24:00']) {
    assert.deepEqual(route('set morning briefing at ' + clock), { type: 'tool', key: 'routine' })
  }
  assert.equal(route('turn off morning briefings').key, 'disableRoutine')
  assert.equal(route('enable afternoon check-ins').afternoon, true)
  assert.equal(route('show me my morning briefing').key, 'brief')
  assert.equal(route('help me plan my day').key, 'brief')
})
test('tasks require one exact match, store the task ID and propose no side effects', () => {
  assert.deepEqual(route('Mark BUY milk as done'), { type: 'tool', key: 'complete', taskId: 'one' })
  assert.equal(route('Delete task buy milk').key, 'remove')
  assert.equal(route('Delete reminder buy milk').key, 'reschedule')
  assert.equal(route('Reschedule task buy milk').taskId, 'one')
  for (const q of ['delete task milk', 'mark Study done', 'mark missing as done'])
    assert.equal(route(q).key, 'day')
  assert.equal(route('delete task buy milk', [...tasks, { ...tasks[0], id: 'other' }]).key, 'day')
  assert.equal(tasks[0].done, false)
  assert.equal(tasks[0].alarm, 'a')
})
test('recognizes commands without treating personal messages or negations as commands', () => {
  for (const q of [
    "Don't delete task buy milk",
    "No, don't turn off sound",
    'I think I should plan my day',
    'plan my day around exams',
    'I want to talk about memory',
    'turn off memory tomorrow',
    'I love to play a game',
  ])
    assert.equal(route(q), undefined)
  assert.equal(route('turn on memory').enabled, true)
  assert.equal(route('mute').enabled, false)
  assert.equal(route('pause animations').enabled, false)
  assert.equal(route('clear chat').key, 'clear')
  assert.equal(route('change mascot').key, 'buddy')
  assert.equal(route('start live chat').enabled, true)
  assert.equal(route('turn off live replies').enabled, false)
})
test('local tools support translated labels, with profile restrictions on the picker and on commands', () => {
  assert.equal(
    chatTool('Mes tâches', 3, [], (s) => (s === 'My tasks' ? 'Mes tâches' : s), 'Résumé').key,
    'day',
  )
  assert.equal(route('भाषा बदलो').key, 'language')
  assert.equal(route('आज की योजना बनाओ').key, 'brief')
  for (const q of ['show my memories', 'turn on memory', 'start voice chat', 'set a reminder'])
    assert.equal(route(q, [], 4), undefined)
  for (let level = 0; level < 5; level++) {
    for (const key of ['live', 'memory', 'remember', 'auto']) assert.equal(permitted(key, level), false)
    assert.equal(route('play a game', [], level).key, 'play')
  }
  for (const key of groups.flat()) assert.ok(permitted(key, 5))
})
test('provider cannot fabricate a local tool, memory permission, task mutation or resolved plan', () => {
  for (const key of ['auto', 'remove', 'complete', 'remember', 'clear', 'live', 'routine'])
    assert.throws(() => parseAction({ type: 'tool', key, enabled: true, taskId: 'one' }, Date.now()))
  const plan = parseAction(
    { type: 'plan', status: 'saved', steps: [{ title: 'Buy milk', when: 'none' }] },
    Date.now(),
  )
  assert.equal(plan.status, undefined)
})
test('resolved plans cannot schedule or save a second time', async () => {
  let calls = 0
  const count = async () => {
    calls++
  }
  const plan = localAction('Remind me to stretch in 10 minutes', Date.now())
  for (const status of ['dismissed', 'saved'])
    await assert.rejects(runPlan({ ...plan, status }, plan.steps, count, count, count))
  assert.equal(calls, 0)
})
