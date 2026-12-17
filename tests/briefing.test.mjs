import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { initial, decodeProfile } from '../src/model.ts'
import { applySlots, atMinute, nextClockTime, dayPlan, counts, message } from '../src/services/day.ts'

const now = +new Date(2026, 11, 15, 7, 10)
const at = (m) => atMinute(now, m)
test('Custom reminder times show the next local occurrence and reject invalid clocks', () => {
  assert.equal(nextClockTime('7:11', now), at(431))
  assert.equal(nextClockTime('07:10', now), at(1440 + 430))
  assert.equal(nextClockTime('00:00', +new Date(2026, 11, 31, 23, 59)), +new Date(2027, 0, 1))
  for (const input of ['', '24:00', '9:5', '29:15', '12:60', '10:20 pm', '-1:09'])
    assert.equal(nextClockTime(input, now), undefined)
})
const task = (id, due, extra = {}) => ({ id, name: 'Private task ' + id, done: false, due, ...extra })
test('Only today, overdue, recurring and undated items are in the briefing', () => {
  const tasks = [
    task('gone', at(300)),
    task('future', at(1440)),
    task('done', at(480), { done: true }),
    task('daily', at(630 - 1440), { daily: true }),
    task('free'),
  ]
  const plan = dayPlan(tasks, now, 480, 25)
  assert.equal(plan.first.id, 'gone')
  assert.equal(plan.total, 3)
  assert.deepEqual(
    plan.slots.map((s) => s.time),
    [at(300), at(480), at(630)],
  )
  assert.deepEqual(
    plan.overdue.map((s) => s.task.id),
    ['gone'],
  )
  const summary = counts(tasks)
  assert.deepEqual(summary, { open: 2, due: [at(300), at(1440)] })
  assert.ok(!JSON.stringify(summary).includes('Private'))
})
test('Proposed blocks protect fixed reminders, include breaks and honour exclusions', () => {
  const tasks = [task('1'), task('2'), task('3'), task('fixed', at(500))]
  const plan = dayPlan(tasks, now, 480, 25, ['2'])
  assert.deepEqual(
    plan.suggested.map((s) => s.time),
    [at(530), at(560)],
  )
  assert.equal(plan.remaining, 1)
  assert.deepEqual(
    plan.suggested.map((s) => s.task.id),
    ['1', '3'],
  )
  assert.equal(tasks[0].due, undefined)
  assert.equal(plan.slots[0].suggested, false)
  assert.equal(dayPlan(tasks, at(1250), 480, 25).suggested.length, 0)
  assert.equal(
    dayPlan(
      Array.from({ length: 10 }, (_, i) => task(i)),
      now,
      480,
      10,
    ).suggested.length,
    5,
  )
})
test('Greeting and first step change with the clock and companion', () => {
  const empty = dayPlan([], now, 480, 25)
  assert.match(
    message(1, 1, (s) => s, empty, now),
    /Good morning/,
  )
  const plan = dayPlan([task('alpha')], now, 480, 25)
  const lines = [0, 1, 2].map((i) => message(i, 1, (s) => s, plan, at(900)))
  assert.ok(lines.every((s) => s.includes('alpha') && s.includes('afternoon')))
  assert.equal(new Set(lines).size, 3)
  assert.match(
    message(1, 1, (s) => s, empty, at(1100)),
    /evening/,
  )
})
test('Accepted slots update existing IDs and clean up on partial or storage failure', async () => {
  const entries = ['one', 'two'].map((id, i) => ({
    task: task(id),
    suggested: true,
    time: Date.now() + 600000 * (i + 1),
  }))
  const cancelled = []
  const cancel = async (id) => cancelled.push(id)
  const fail = async () => {
    throw Error('blocked')
  }
  const scheduled = async (_, id) => 'alarm-' + id
  await assert.rejects(
    applySlots(
      entries,
      (_, id) => (id === 'two' ? fail() : scheduled(_, id)),
      cancel,
      async () => assert.fail(),
    ),
  )
  assert.deepEqual(cancelled, ['alarm-one'])
  await assert.rejects(applySlots(entries, scheduled, cancel, fail))
  assert.deepEqual(cancelled, ['alarm-one', 'alarm-one', 'alarm-two'])
  await applySlots(entries, scheduled, cancel, async (saved) =>
    assert.deepEqual(
      saved.map((t) => t.alarm),
      ['alarm-one', 'alarm-two'],
    ),
  )
  await assert.rejects(
    applySlots([{ ...entries[0], suggested: false }], scheduled, cancel, async () => assert.fail()),
  )
})
test('Older profiles stay opted out and settings survive a restart', () => {
  const prefs = { ...initial, ready: true, level: 5 }
  const decode = (routine) =>
    decodeProfile(JSON.stringify({ prefs: { ...prefs, routine }, tasks: [] })).prefs.routine
  assert.equal(decode(undefined), undefined)
  assert.equal(decode({ minute: 800, afternoon: true }), undefined)
  const routine = { minute: 480, afternoon: true }
  assert.deepEqual(decode(routine), routine)
  const labels = JSON.parse(readFileSync('src/data/brief-copy.json', 'utf8'))
  assert.equal(labels.length, 36)
  assert.ok(labels.every((row) => row.length === 6 && row.every(Boolean)))
})
