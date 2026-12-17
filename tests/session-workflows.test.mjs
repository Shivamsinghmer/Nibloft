import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionReads, planSource, withReadSignal } from '../src/services/sessionReads.ts'
import { connectedProposal, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { canReadSingle, freezeReview, prepareMailStep } from '../src/services/guidedReview.ts'
import { selectSource, verifyFlow, afterSave } from '../src/services/workflows.ts'
import { reviewRead } from '../src/services/readReview.ts'
import { currentDialog, decideDialog } from '../src/services/dialogs.ts'

const now = Date.now()
const accounts = Object.fromEntries(
  ['gmail', 'drive', 'tasks', 'calendar', 'slack'].map((app) => [
    app,
    {
      id: app + '1',
      label: app,
      twoWay: true,
      channel: app === 'slack' ? '#club' : undefined,
    },
  ]),
)
const t = (x) => x
const route = (text, voice = false) =>
  voice
    ? voiceProposal(text, { level: 5, t, tasks: [], intent: 'talk', listening: false }, now)
    : connectedProposal(text, 5, now)
const handoff = 'Search Gmail for trigger test and create a Google Task'
const full = 'Search Gmail for trigger test then create a presentation from it and share it on Slack'
const row = (app, extra = {}) => ({
  app,
  id: 'record',
  accountId: accounts[app].id,
  text: 'Trigger test',
  day: '',
  expires: now + 300000,
  version: 'v1',
  ...extra,
})
function review(session, tool) {
  session.offer(tool, now)
  return session.take(tool, accounts, now)
}
function searched(tool) {
  const draft = freezeReview(planSource(tool, now), accounts)
  return { ...draft, lookup: { ...draft.lookup, anchor: now } }
}
for (const voice of [false, true]) {
  test(
    (voice ? 'call' : 'chat') + ' reuses a read permission for the exact plan but never for writes',
    async () => {
      const session = sessionReads()
      const first = review(session, route('Search Gmail for trigger test', voice))
      reviewRead(
        first,
        1,
        voice,
        t,
        'Search',
        (grant) => {
          assert.ok(grant)
          first.allow(now)
        },
        () => assert.fail(),
      )
      decideDialog(currentDialog(), 0)
      const tool = route(handoff, voice)
      const access = review(session, tool)
      assert.equal(access.permitted, true)
      let searchedOnce = 0
      reviewRead(
        access,
        1,
        voice,
        t,
        'Search',
        (grant) => {
          assert.equal(grant, false)
          searchedOnce++
        },
        () => assert.fail(),
      )
      assert.equal(currentDialog(), undefined)
      assert.equal(searchedOnce, 1)
      const source = searched(tool)
      assert.equal(source.lookup.query, 'trigger test')
      assert.equal(canReadSingle(source), false)
      assert.equal(session.refresh(tool, source, accounts, now).permitted, true)
      const selected = {
        ...row('gmail'),
        get body() {
          throw Error('unexpected body read')
        },
      }
      const draft = selectSource(source, selected, selected.accountId, now)
      assert.equal(draft.app, 'tasks')
      assert.equal(draft.text, 'Trigger test')
      assert.equal(draft.workflow.guided, true)
      assert.equal(draft.workflow.index, 1)
      assert.equal(payload(draft, now).title, selected.text)
      assert.equal(review(session, { ...tool, external: draft }), undefined)
      assert.equal(session.refresh(tool, draft, accounts, now), undefined)
      await verifyFlow(draft, async (key) => accounts[key], now)
      await assert.rejects(
        verifyFlow(draft, async (key) => (key === 'tasks' ? { id: 'new' } : accounts[key]), now),
        /stale/,
      )
    },
  )
}
test('only selected Gmail content enters a local Slides draft, and a real file ID is needed for a Slack preview', async () => {
  const session = sessionReads()
  const tool = route(full)
  assert.ok(review(session, tool).allow(now))
  const source = searched(tool)
  const selected = row('gmail', { sender: 'Test' })
  const ready = session.preview(selected, accounts, now)
  assert.ok(ready.permitted && session.refresh(tool, source, accounts, now).permitted)
  const create = await prepareMailStep(
    source,
    selected,
    'gmail1',
    async (d) => {
      assert.equal(d.lookup.message.id, selected.id)
      return [{ ...selected, body: 'Bring a poster. Doors open at noon.' }]
    },
    () => now,
  )
  assert.equal(create.google.format, 'slides')
  assert.equal(create.workflow.guided, true)
  assert.throws(() => afterSave(create, 'drive1', now), /stale/)
  const post = afterSave(create, 'drive1', now, 'file1')
  assert.equal(post.text, 'https://drive.google.com/open?id=file1')
  assert.equal(review(session, { ...tool, external: post }), undefined)
  session.end()
  await assert.rejects(
    withReadSignal(new AbortController().signal, ready, async () => assert.fail()),
    /stale/,
  )
})
test('Slack to task, calendar to Slack, and timed calendar requests reach the intended review', async () => {
  for (const [text, to] of [
    ['Read my Slack messages and create a task', 'tasks'],
    ['Read my calendar and share it on Slack', 'slack'],
    ['Show my Slack messages and add an event tomorrow at six PM', 'calendar'],
    ['Search Gmail for trigger test and create a calendar event tomorrow at six PM', 'calendar'],
  ]) {
    const tool = route(text, true)
    const d = searched(tool)
    await verifyFlow(d, async (k) => accounts[k], now)
    const next = selectSource(d, row(d.app), accounts[d.app].id, now)
    assert.equal(next.app, to, text)
    if (to === 'calendar') assert.equal(next.clock, '18:00', text)
    assert.equal(next.workflow.guided, true)
    await verifyFlow(next, async (k) => accounts[k], now)
  }
})
test('Drive link transfers use metadata alone and keep the target channel separate from the source', async () => {
  const tool = route('Find my notes in Drive and post to Slack #club')
  const d = searched(tool)
  assert.equal(d.channel, undefined)
  await verifyFlow(d, async (key) => accounts[key], now)
  const next = selectSource(d, row('drive'), 'drive1', now)
  assert.match(next.text, /^Trigger test https:\/\/drive.google.com/)
  assert.equal(next.channel, '#club')
  await verifyFlow(next, async (key) => accounts[key], now)
})
test('modified, expired, scheduled and model plans never inherit a chat grant', () => {
  const session = sessionReads()
  const tool = route(full)
  review(session, tool).allow(now)
  const d = tool.external
  for (const patch of [
    { occurrence: 'routine' },
    { goal: 'model' },
    { index: 1 },
    { expires: now - 1 },
    { bindings: { gmail: 'other' } },
  ]) {
    assert.equal(
      review(session, { ...tool, external: { ...d, workflow: { ...d.workflow, ...patch } } }),
      undefined,
    )
  }
  assert.equal(review(session, { ...tool, external: { ...d, lookup: { query: 'other' } } }), undefined)
  assert.equal(review(session, { ...tool, status: 'dismissed' }), undefined)
  assert.equal(review(session, route('Read my Slack messages in #other and create a task')), undefined)
  assert.equal(review(sessionReads(), tool).permitted, false)
})
