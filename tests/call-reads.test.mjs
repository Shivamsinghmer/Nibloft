import test from 'node:test'
import assert from 'node:assert/strict'
import { callReads, directCallRead } from '../src/services/callReads.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { connectedProposal } from '../src/services/connected.ts'
import { actionReply, cancelledStep } from '../src/services/actionReply.ts'
import { callReadCopy } from '../src/services/callReadCopy.ts'

const accounts = {
  calendar: { id: 'c1', label: 'Work', handle: 'opaque' },
  slack: { id: 's1', label: 'Workspace', channel: '#club', twoWay: true, handle: 'opaque' },
}
const t = (x) => x
const now = Date.now()
const speak = (text) => voiceProposal(text, { level: 5, intent: 'chat', tasks: [], t }, now)
const calendar = () => speak('Show my calendar')
const slack = () => speak('Show my Slack messages')
function request(call, tool, bindings = accounts, at = now) {
  call.offer(tool, at)
  return call.take(tool, bindings, at)
}
test('one tap covers both displayed sources only while the same call is active', () => {
  const call = callReads()
  const first = request(call, calendar())
  assert.equal(first.permitted, false)
  assert.deepEqual(
    first.scopes.map((s) => s.app),
    ['calendar', 'slack'],
  )
  assert.equal(JSON.stringify(first).includes('opaque'), false)
  assert.ok(first.allow(now))
  const next = connectedProposal('Show my Slack messages', 5, now)
  const second = request(call, next)
  assert.ok(second.permitted)
  assert.ok(request(call, speak('Show my calendar tomorrow'), accounts, now + 600000).permitted)
  call.end()
  assert.equal(second.signal.aborted, true)
  assert.equal(request(call, slack()), undefined)
  assert.equal(request(callReads(), slack()).permitted, false)
})
test('read once, stale dialogs, replayed items and chat lookups cannot grant access', () => {
  const call = callReads()
  const tool = calendar()
  assert.equal(call.take(tool, accounts), undefined)
  call.offer(tool, now)
  assert.equal(call.take({ ...tool }, accounts, now), undefined)
  const once = call.take(tool, accounts, now)
  assert.ok(once.valid(now))
  assert.equal(call.take(tool, accounts, now), undefined)
  const second = request(call, slack())
  assert.equal(second.permitted, false)
  assert.equal(once.allow(now), false)
  assert.equal(second.allow(now + 120000), false)
  call.offer(tool, now)
  assert.equal(call.take(tool, accounts, now + 120000), undefined)
  const pending = request(call, calendar())
  call.end()
  assert.equal(pending.allow(now), false)
})
test('account or channel changes require fresh consent and posting-only Slack is excluded', () => {
  const call = callReads()
  assert.ok(request(call, calendar()).allow(now))
  for (const delta of [{ id: 's2' }, { channel: '#second' }, { label: 'Other' }]) {
    const changed = { ...accounts, slack: { ...accounts.slack, ...delta } }
    assert.equal(request(call, slack(), changed).permitted, false)
  }
  assert.equal(request(call, calendar(), { calendar: { ...accounts.calendar, id: 'c2' } }).permitted, false)
  assert.equal(request(call, speak('Show my Slack messages in #different')), undefined)
  const legacy = { ...accounts, slack: { ...accounts.slack, twoWay: false } }
  assert.equal(request(call, slack(), legacy), undefined)
  const single = request(call, calendar(), legacy)
  assert.deepEqual(
    single.scopes.map((s) => s.app),
    ['calendar'],
  )
  single.allow(now)
  assert.equal(request(call, slack()).permitted, false)
})
test('edits, transfers, other apps, automation and nested lookups always require separate review', () => {
  const call = callReads()
  request(call, calendar()).allow(now)
  for (const text of [
    'Send a Slack message saying hello',
    'Edit my calendar tomorrow',
    'Search Gmail for test',
    'Search Google Drive for test',
    'Show my Google Tasks',
    'Add an event to Google Calendar tomorrow at six PM',
  ]) {
    assert.equal(directCallRead(speak(text)), false, text)
  }
  const d = calendar()
  for (const fields of [
    { item: {} },
    { from: 'slack' },
    { transferTo: 'tasks' },
    { workflow: {} },
    { google: {} },
    { alert: {} },
    { lookup: { day: '2026-02-31' } },
    { lookup: { message: {} } },
    { lookup: { change: {} } },
    { lookup: { query: 'all' } },
  ]) {
    assert.equal(request(call, { ...d, external: { ...d.external, ...fields } }), undefined)
  }
  for (const fields of [{ goal: 'plan' }, { status: 'saved' }, { continuation: true }]) {
    assert.equal(request(call, { ...d, ...fields }), undefined)
  }
})
test('call and chat receipts distinguish empty calendars and cancelled reviews from failed writes', () => {
  const empty = { source: 'calendar', label: 'Search', count: 0, state: 'done' }
  const reply = (draft, status = 'dismissed', activity = []) =>
    actionReply({ ...calendar(), status, activity, cancelledStep: cancelledStep(draft) }, t, 1)
  assert.match(reply(calendar().external, 'saved', [empty]), /no events/)
  assert.match(reply(calendar().external, 'dismissed', [empty]), /no events/)
  assert.match(reply({ app: 'slack', text: 'private' }), /cancelled the Slack post/)
  assert.match(reply({ app: 'gmail', google: { kind: 'reply' } }), /cancelled the email/)
  assert.match(reply({ app: 'calendar' }), /calendar change/)
  assert.match(reply({ app: 'slack' }, 'unknown', [empty]), /couldn’t confirm/)
  assert.match(
    reply({ app: 'slack' }, 'dismissed', [{ receipt: 'slides', state: 'done' }]),
    /created.*cancelled/,
  )
  assert.equal(callReadCopy(0).allow, 'Allow for this call')
  assert.notEqual(callReadCopy(2).once, callReadCopy(1).once)
})
