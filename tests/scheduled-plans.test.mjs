import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, decodeProfile } from '../src/model.ts'
import { connectedProposal, proposalName, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { prepareDay, scheduledDraft, planRun } from '../src/services/scheduledPlans.ts'
import { dateKey, summarize } from '../src/services/digest.ts'
import { selectSource, verifyFlow } from '../src/services/workflows.ts'

const at = (hour, minute = 0) => +new Date(2026, 11, 17, hour, minute)
const now = at(8),
  day = dateKey(now)
const ctx = {
  level: 5,
  t: (s) => s,
  briefing: '',
  tasks: [],
  intent: '',
  listening: false,
  memoryReady: true,
}
const ids = { calendar: 'a'.repeat(64), gmail: 'b'.repeat(64), slack: 'c'.repeat(64) }
const plan = { minute: 480, afternoon: false, sources: ids, automation: { plan: true } }
const flow = { ...plan, automation: { route: ['gmail', 'slides', 'slack'], channel: '#class' } }
function summary(app, items) {
  return summarize(
    app,
    ids[app],
    items.map((entry) => ({ id: 'unique', app, accountId: ids[app], day, ...entry })),
    now,
    true,
  )
}
const report = {
  calendar: summary('calendar', [{ text: 'Exam', clock: '08:15', minutes: 45 }]),
  gmail: summary('gmail', [{ text: 'Lecture', body: 'Private body', sender: 'x@example.org' }]),
  slack: summary('slack', [{ text: 'Check final draft', id: now / 1000 - 100 + '.000000' }]),
}
test('Chat and call propose schedule settings, with no reads, and respect restrictions', () => {
  const cases = [
    ['Every morning check my emails, calendar and slack and plan my day', undefined],
    ['Every morning at 7:30 am check my Gmail, Calendar and Slack and plan my day', 450],
    ['At eight thirty every day check my emails, calendar and Slack and plan my day', 510],
    ['Check my emails, calendar and Slack and plan my day every morning at 9', 540],
  ]
  for (const [q, minute] of cases) {
    const typed = connectedProposal(q, 5, now)
    assert.equal(typed.key, 'routine')
    assert.equal(typed.minute, minute)
    assert.equal(typed.external, undefined)
    assert.deepEqual(typed.schedule.automation, { plan: true })
    assert.deepEqual(typed.schedule.apps.sort(), ['calendar', 'gmail', 'slack'])
    assert.deepEqual(voiceProposal('Hey Inky, ' + q, ctx, now), connectedProposal(q, 5, now))
    assert.equal(connectedProposal(q, 4, now), undefined)
    assert.equal(voiceProposal(q, { ...ctx, listening: true }, now), undefined)
  }
  assert.equal(
    connectedProposal('Create a Google Doc called Daily tasks with text Check email', 5, now).key,
    'connected',
  )
  assert.equal(connectedProposal('Every morning at 9 pm check email', 5, now).minute, undefined)
})
test('Recurring chains retain only the route, with no implied consent to read destinations', () => {
  const q = 'Every morning at 8 read an email, create a presentation from it and share it on Slack #class'
  const action = connectedProposal(q, 5, now)
  assert.deepEqual(action.schedule, { apps: ['gmail'], automation: flow.automation })
  assert.deepEqual(voiceProposal(q, ctx, now), action)
  const second = connectedProposal('Every day turn a Slack message into a Google Task', 5, now)
  assert.deepEqual(second.schedule.automation.route, ['slack', 'tasks'])
  const mail = connectedProposal(
    'Every day read my calendar then create a Google Sheet then email it to jane@example.org',
    5,
    now,
  )
  assert.deepEqual(mail.schedule.apps, ['calendar'])
  assert.doesNotMatch(JSON.stringify(mail), /@|example/)
})
test('Profile restoration allowlists routes and rejects recipient injection and invalid source grants', () => {
  const decode = (routine, level = 5) =>
    decodeProfile(JSON.stringify({ prefs: { ...initial, ready: true, level, routine }, tasks: [] })).prefs
      .routine
  assert.deepEqual(
    decode({
      ...flow,
      automation: { ...flow.automation, to: 'eve@example.org', send: true, approved: true },
    }),
    flow,
  )
  for (const r of [
    { ...flow, sources: { slack: ids.slack } },
    { ...flow, automation: { route: ['gmail', 'delete'] } },
    { ...flow, automation: { ...flow.automation, channel: '@everyone' } },
  ])
    assert.equal(decode(r).automation, undefined)
  assert.equal(decode(flow, 4).automation, undefined)
  assert.deepEqual(decode(plan), plan)
})
test('Morning blocks avoid real meetings and prior daily reminders, with no duplicate plan after approval', () => {
  const reminder = { id: 'one', due: at(9, 15) - 86400000, daily: true, done: false }
  const prepared = prepareDay(plan, report, [reminder], now)
  assert.deepEqual(prepared.blocks, [
    { app: 'gmail', due: at(10) },
    { app: 'slack', due: at(10, 45) },
  ])
  assert.doesNotMatch(JSON.stringify(prepared), /Exam|Lecture|draft|example/)
  assert.equal(prepareDay(plan, report, [], at(7)), undefined)
  assert.deepEqual(prepareDay(plan, report, [{ run: planRun(day) }], now).blocks, [])
  for (const calendar of [
    undefined,
    { ...report.calendar, full: true },
    { ...report.calendar, failed: true },
    { ...report.calendar, at: at(6) },
    { ...report.calendar, accountId: 'other' },
    summary('calendar', [{ text: 'Away' }]),
  ]) {
    const result = prepareDay(plan, { ...report, calendar }, [], now)
    assert.equal(result.blocks.length, 2)
    assert.ok(result.blocks.every((b) => !b.due))
  }
  assert.equal(prepareDay(plan, report, [], at(10)).blocks.length, 0)
})
test('A scheduled source can only start an interactive scoped review with a fresh account', async () => {
  const prepared = prepareDay(flow, report, [], now)
  const ready = { ...report, prepared }
  const request = scheduledDraft(flow, ready, now)
  assert.equal(proposalName(request), 'Gmail → Google Slides → Slack')
  assert.equal(request.workflow.index, 0)
  assert.equal(request.workflow.steps[2].channel, '#class')
  assert.equal(payload(request, now), undefined)
  assert.equal(request.selections.length, 1)
  assert.doesNotMatch(JSON.stringify(request), /Private body|x@example/)
  assert.throws(() => selectSource(request, request.selections[0], ids.gmail, now), /unavailable/)
  await assert.rejects(
    verifyFlow(request, async () => ({ id: 'other' }), now),
    /stale/,
  )
  await assert.rejects(
    verifyFlow(request, async () => ({ id: ids.gmail }), now + 300000),
    /stale/,
  )
  for (const outcome of ['saved', 'unknown'])
    assert.equal(scheduledDraft(flow, { ...ready, prepared: { ...prepared, outcome } }, now), undefined)
  assert.equal(scheduledDraft(flow, ready, at(9)), undefined)
  assert.equal(scheduledDraft({ ...flow, sources: { gmail: 'other' } }, ready, now), undefined)
})
