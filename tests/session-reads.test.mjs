import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionReads, directRead, withReadSignal } from '../src/services/sessionReads.ts'
import { reviewRead } from '../src/services/readReview.ts'
import { currentDialog, decideDialog } from '../src/services/dialogs.ts'
import { appFollowUp, followDraft } from '../src/services/appFollowUp.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { connectedProposal } from '../src/services/connected.ts'
import { actionReply, cancelledStep } from '../src/services/actionReply.ts'
import { sessionReadCopy } from '../src/services/sessionReadCopy.ts'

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
  const call = sessionReads()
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
  assert.equal(request(sessionReads(), slack()).permitted, false)
})
test('read once, stale dialogs, replayed items and chat lookups cannot grant access', () => {
  const call = sessionReads()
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
  const call = sessionReads()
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
test('writes, transfers, setup, automation and nested lookups never inherit permission', () => {
  const call = sessionReads()
  request(call, calendar()).allow(now)
  for (const text of [
    'Send a Slack message saying hello',
    'Edit my calendar tomorrow',
    'Connect Gmail',
    'Connect Google Docs',
    'Draft a reply to my latest email',
    'Edit Google Docs Science',
    'Share Google Sheets Science',
    'Create Google Slides Science',
    'Complete my Google Tasks',
    'Add an event to Google Calendar tomorrow at six PM',
  ]) {
    assert.equal(directRead(speak(text)), false, text)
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
  assert.equal(sessionReadCopy(0).allow, 'Allow for this call')
  assert.notEqual(sessionReadCopy(2).once, sessionReadCopy(1).once)
})

const linked = {
  ...accounts,
  gmail: { id: 'g1', label: 'Work', twoWay: true, handle: 'gmail-token' },
  drive: { id: 'd1', label: 'Work', twoWay: true, handle: 'drive-token' },
  tasks: { id: 't1', label: 'Work', twoWay: true, handle: 'task-token' },
}
const commands = [
  ['Search Gmail for test', 'gmail'],
  ['Show my Google Tasks', 'tasks'],
  ['Search Google Drive for test', 'drive'],
  ['Search Google Docs for test', 'docs'],
  ['Search Google Sheets for test', 'sheets'],
  ['Search Google Slides for test', 'slides'],
  ['Show my calendar tomorrow', 'calendar'],
  ['Show my Slack messages', 'slack'],
]
for (const inCall of [false, true]) {
  test(
    (inCall ? 'call' : 'chat') +
      ' asks once for all eight services, with one named account and the selected channel',
    () => {
      const session = sessionReads()
      let count = 0
      for (const [text, app] of commands) {
        const tool = inCall ? speak(text) : connectedProposal(text, 5, now)
        assert.equal(tool.external.lookup.format ?? tool.external.app, app)
        const access = request(session, tool, linked)
        assert.equal(access.permitted, count > 0, text)
        reviewRead(
          access,
          1,
          inCall,
          t,
          'Search',
          (grant) => {
            if (grant) assert.ok(access.allow(now))
            count++
          },
          () => assert.fail('unexpected cancellation'),
        )
        if (app === 'gmail') {
          const dialog = currentDialog()
          assert.equal(count, 0)
          assert.deepEqual(
            dialog.buttons.map((b) => b.text),
            [inCall ? 'Allow for this call' : 'Allow for this chat', 'Read once', 'Cancel'],
          )
          assert.equal(dialog.details.length, 2)
          const copy = JSON.stringify(dialog)
          for (const name of [
            'Calendar',
            'Tasks',
            'Gmail',
            'Drive',
            'Docs',
            'Sheets',
            'Slides',
            'Slack',
            '#club',
          ])
            assert.ok(copy.includes(name))
          assert.doesNotMatch(copy, /token|opaque/)
          decideDialog(dialog, 0)
          decideDialog(dialog, 0)
        }
        assert.equal(currentDialog(), undefined)
      }
      assert.equal(count, 8)
      const email = speak('Search Gmail for project')
      assert.ok(session.refresh(email, email.external, linked).permitted)
      assert.equal(session.refresh(email, calendar().external, linked), undefined)
      assert.equal(request(sessionReads(), email, linked).permitted, false)
      session.end()
    },
  )
}
test('reading once and cancelling leave other services and content unapproved', () => {
  for (const button of [1, 2, undefined]) {
    const session = sessionReads()
    const access = request(session, speak('Show my Google Sheets'), linked)
    let result
    reviewRead(
      access,
      1,
      false,
      t,
      'Read',
      (grant) => {
        result = grant
      },
      () => {
        result = 'cancel'
      },
    )
    decideDialog(currentDialog(), button)
    assert.equal(result, button === 1 ? false : 'cancel')
    assert.equal(request(session, speak('Show my Google Tasks'), linked).permitted, false)
    assert.equal(
      session.preview({ app: 'drive', id: 'a', expires: now + 30000, accountId: 'd1' }, linked).permitted,
      false,
    )
  }
})
test('selected previews respect ownership, expiry, unlinked accounts and cancelled requests', async () => {
  const session = sessionReads()
  request(session, calendar(), linked).allow(now)
  const sheet = new AbortController()
  const row = { app: 'gmail', text: 'Report', id: 'm1', expires: now + 30000, accountId: 'g1', version: '' }
  assert.equal(session.preview({ ...row, expires: now }, linked, now), undefined)
  assert.equal(session.preview({ ...row, accountId: 'other' }, linked), undefined)
  assert.equal(session.preview(row, accounts), undefined)
  assert.equal(session.preview({ ...row, savedMail: {} }, linked), undefined)
  for (const format of ['docs', 'sheets', 'slides']) {
    const file = { ...row, app: 'drive', accountId: 'd1', format }
    assert.ok(session.preview(file, linked).permitted)
    assert.equal(session.preview(file, { ...linked, drive: { ...linked.drive, twoWay: false } }), undefined)
  }
  const replaced = { ...linked, gmail: { ...linked.gmail, id: 'g2' } }
  assert.equal(request(session, speak('Show my Gmail'), replaced).permitted, false)
  const email = session.preview(row, linked)
  const plan = appFollowUp('Read the first email', [row, { ...row, id: 'm2' }], now)
  assert.equal(plan.rows.length, 1)
  const read = followDraft(plan, row, now, { kind: 'read', source: row, body: 'Sample' })
  assert.equal(read.google.kind, 'read')
  assert.equal(read.google.send, undefined)
  const pending = withReadSignal(sheet.signal, email, async (signal) => {
    session.end()
    assert.ok(signal.aborted)
    return 'late result'
  })
  await assert.rejects(pending, /stale/)
  await assert.rejects(
    withReadSignal(sheet.signal, email, async () => assert.fail()),
    /stale/,
  )
})
test('malformed nested requests and writes cannot consume a read grant', () => {
  const session = sessionReads()
  request(session, calendar(), linked).allow(now)
  const tool = speak('Search Google Docs for report')
  for (const patch of [
    { kind: 'edit' },
    { kind: 'create' },
    { kind: 'share' },
    { prompt: 'write' },
    { send: true },
    { source: {} },
    { format: 'sheets' },
  ]) {
    assert.equal(
      request(
        session,
        { ...tool, external: { ...tool.external, google: { ...tool.external.google, ...patch } } },
        linked,
      ),
      undefined,
    )
  }
  for (const lookup of [
    { query: 'x'.repeat(161) },
    { message: {} },
    { format: 'html' },
    { change: {} },
    { anchor: 1 },
  ])
    assert.equal(
      request(session, { ...tool, external: { ...tool.external, google: undefined, lookup } }, linked),
      undefined,
    )
  for (let lang = 0; lang <= 36; lang++) {
    const copy = sessionReadCopy(lang, false)
    assert.ok(copy.allow && copy.once && copy.info)
    if (lang <= 12) assert.notEqual(copy.allow, sessionReadCopy(lang, true).allow)
  }
})
