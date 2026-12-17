import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskFollowUp, changedTime, matchesTask } from '../src/services/taskFollowUp.ts'
import { actionReply } from '../src/services/actionReply.ts'
import { localAction, runPlan } from '../src/services/actions.ts'
import { voiceProposal } from '../src/services/callActions.ts'

const at = (hour, minute = 0, day = 17) => +new Date(2026, 11, day, hour, minute)
const now = at(12)
const saved = {
  type: 'plan',
  id: 'run-test',
  steps: [{ title: 'Read' }],
  status: 'saved',
  savedAt: now - 1000,
}
const task = Object.freeze({
  id: 'read1',
  name: 'Read chapter one',
  run: saved.id,
  alarm: 'original',
  due: at(14),
  done: false,
})
const ask = (text, previous = saved, tasks = [task]) => taskFollowUp(text, previous, tasks, now)

test('chat and voice follow-ups target the reviewed task and keep changes pending', () => {
  for (const [text, due] of [
    ['Move it to 6 PM', at(18)],
    ['Actually, make it six thirty P.M.', at(18, 30)],
    ['Hey Inky, move that reminder to 6 pm tomorrow.', at(18, 0, 18)],
    ['Reschedule this task for tomorrow at six pm', at(18, 0, 18)],
    ['Change it to tomorrow', at(14, 0, 18)],
    ['Push it back by ten minutes', at(14, 10)],
    ['Move it 30 minutes earlier', at(13, 30)],
    ['Move it by an hour', at(15)],
    ['Make it in twenty minutes', at(12, 20)],
    ['इसे कल शाम छह बजे कर दो', at(18, 0, 18)],
    ['इसको दस मिनट बाद कर दो', at(12, 10)],
    ['isko kal shaam six baje kar do', at(18, 0, 18)],
  ]) {
    const tool = ask(text)
    assert.equal(tool?.key, 'reschedule', text)
    assert.equal(tool.taskId, task.id)
    assert.equal(tool.expectedName, task.name)
    assert.equal(tool.newDue, due, text)
    assert.equal(tool.status, undefined)
    assert.equal(
      actionReply(tool, (x) => x, 1),
      '',
    )
    assert.ok(matchesTask(tool, task))
  }
})
test('unclear times require clarification and approvals are never a time', () => {
  for (const text of ['Move it', 'Change it to six', 'Reschedule it for 6:30', 'Move it to six thirty']) {
    assert.equal(ask(text)?.key, 'reschedule')
    assert.equal(ask(text).newDue, undefined)
  }
  for (const text of [
    'yes',
    'confirm',
    'send it',
    'stop',
    'at 25:00',
    'cancel',
    '6:30',
    '30 hours earlier',
  ]) {
    assert.equal(changedTime(text, task, now), undefined, text)
  }
  assert.equal(changedTime('18:30', task, now), at(18, 30))
  assert.equal(changedTime('कल शाम छह बजे', task, now), at(18, 0, 18))
})
test('no task inference from stale, cancelled, multi-step, remote, recurring or unrelated work', () => {
  for (const previous of [
    { ...saved, savedAt: now - 600001 },
    { ...saved, savedAt: now + 1 },
    { ...saved, status: undefined },
    { ...saved, status: 'dismissed' },
    { ...saved, steps: [...saved.steps, ...saved.steps] },
    { ...saved, type: 'tool', key: 'connected', taskId: task.id },
  ]) {
    assert.equal(ask('Move it to 6 pm', previous), undefined)
  }
  for (const tasks of [
    [],
    [task, { ...task, id: 'extra' }],
    [{ ...task, done: true }],
    [{ ...task, daily: true }],
  ]) {
    assert.equal(ask('Move it to 6 pm', saved, tasks), undefined)
  }
  for (const text of [
    'yes',
    'do it',
    'move it to Slack',
    'make it shorter',
    'change it to 5 pm and send an email',
    'delete it',
    'complete it tomorrow',
  ]) {
    assert.equal(ask(text), undefined, text)
  }
})
test('an explicit name resolves uniquely, and changes invalidate an open approval', () => {
  const text = 'Reschedule my task Read chapter one to 7 pm'
  const tool = ask(text, { type: 'day' })
  assert.equal(tool?.taskId, task.id)
  assert.equal(ask(text, saved, [task, { ...task, id: 'second' }]).key, 'day')
  assert.equal(ask('Move the task Read chapter one to 7 pm', { type: 'day' }).taskId, task.id)
  for (const delta of [
    { due: at(15) },
    { alarm: 'new' },
    { name: 'Changed' },
    { id: 'second' },
    { done: true },
    { daily: true },
  ]) {
    assert.equal(matchesTask(tool, { ...task, ...delta }), false)
  }
})
test('a confirmed move is a new reference, cancellation keeps the task and completion remains a proposal', () => {
  const moved = { ...ask('Move it to 6 pm'), status: 'saved', savedAt: now }
  const tasks = [{ ...task, due: moved.newDue, alarm: 'updated' }]
  assert.equal(ask('move it 10 minutes later', moved, tasks).newDue, at(18, 10))
  assert.equal(ask('mark that task as done', moved, tasks).key, 'complete')
  assert.equal(ask('इसे पूरा कर दो', moved, tasks).key, 'complete')
  assert.equal(ask('wo reminder hata do', moved, tasks).clearAlert, true)
  const clear = ask('cancel that reminder', moved, tasks)
  assert.equal(clear.key, 'reschedule')
  assert.equal(clear.clearAlert, true)
  assert.match(
    actionReply({ ...clear, status: 'saved' }, (x) => x, 1),
    /kept the task/,
  )
  assert.match(
    actionReply(moved, (x) => x, 1),
    /updated/,
  )
})

test('typed and spoken plans can be edited in review and followed up using their saved identity', async () => {
  const start = Date.now()
  const ctx = {
    level: 5,
    tasks: [],
    t: (s) => s,
    briefing: 'Daily briefing',
    memoryReady: true,
    intent: '',
    listening: false,
  }
  for (const plan of [
    localAction('Remind me to stretch in 10 minutes', start),
    voiceProposal('Remind me to stretch in ten minutes', ctx, start),
  ]) {
    assert.equal(plan.type, 'plan')
    const tasks = []
    await runPlan(
      plan,
      [{ ...plan.steps[0], title: 'Stretch shoulders' }],
      async () => 'mock-alert',
      async () => assert.fail(),
      async (items) => tasks.push(...items),
    )
    const action = taskFollowUp(
      'Push it back by five minutes',
      { ...plan, status: 'saved', savedAt: start },
      tasks,
      start + 1000,
    )
    assert.equal(action.expectedName, 'Stretch shoulders')
    assert.equal(action.newDue, start + 15 * 60000)
    assert.equal(tasks[0].due, start + 10 * 60000)
    assert.equal(action.status, undefined)
  }
})
