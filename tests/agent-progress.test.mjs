import test from 'node:test'
import assert from 'node:assert/strict'
import { connectedProposal, readApproved, submit, payload } from '../src/services/connected.ts'
import { checkpoint, directWriteReview, reviewFacts, singleHandoff } from '../src/services/agentProgress.ts'
import { planSource, sessionReads } from '../src/services/sessionReads.ts'
import { freezeReview } from '../src/services/guidedReview.ts'
import { selectSource } from '../src/services/workflows.ts'
import { reviewRead } from '../src/services/readReview.ts'
import { Alert, currentDialog, decideDialog } from '../src/services/dialogs.ts'

const now = Date.now()
const route = (q) => connectedProposal(q, 5, now)
const accounts = { gmail: { id: 'mail', label: 'school' }, tasks: { id: 'tasks', label: 'school' } }

test('chat can search one subject and prepare a task with exactly one write decision and a verified result', async () => {
  const tool = route('Search Gmail for Nibloft trigger test and create a Google Task')
  const session = sessionReads()
  session.offer(tool, now)
  const permission = session.take(tool, accounts, now)
  const source = freezeReview(planSource(tool, now), accounts)
  const plan = reviewFacts(source)
  assert.deepEqual(plan.steps, [
    { source: 'gmail', label: 'Read' },
    { source: 'tasks', label: 'Add a task' },
  ])
  const signal = new AbortController().signal
  let result,
    reads = 0,
    writes = 0,
    checks = 0
  const read = () =>
    readApproved(
      source,
      'mail',
      async () => accounts.gmail,
      async () => 'test',
      signal,
      () => assert.fail(),
      async (url) => {
        reads++
        if (reads === 1) {
          assert.equal(new URL(url).searchParams.get('q'), 'Nibloft trigger test')
          return Response.json({ messages: [{ id: 'sample' }] })
        }
        assert.equal(new URL(url).searchParams.get('format'), 'metadata')
        return Response.json({
          id: 'sample',
          payload: { headers: [{ name: 'Subject', value: 'Test subject' }] },
        })
      },
    )
  reviewRead(
    permission,
    1,
    false,
    (x) => x,
    'Search',
    (grant) => {
      assert.equal(grant, false)
      result = read()
    },
    () => assert.fail(),
    plan,
  )
  assert.equal(currentDialog().review.kind, 'read')
  assert.equal(reads, 0)
  decideDialog(currentDialog(), 1)
  const rows = await result
  assert.equal(reads, 2)
  assert.ok(singleHandoff(source, rows, 'mail', now))
  assert.equal(singleHandoff(source, [...rows, ...rows], 'mail', now), false)
  assert.equal(singleHandoff(source, rows, 'different', now), false)
  assert.equal(singleHandoff(source, rows, 'mail', rows[0].expires), false)
  const draft = selectSource(source, rows[0], 'mail', now)
  const review = reviewFacts(draft)
  assert.deepEqual(review, { kind: 'save', steps: plan.steps, index: 1 })
  assert.equal(draft.text, 'Test subject')
  assert.ok(!JSON.stringify(review).includes('Test subject'))
  const write = () =>
    submit(
      draft,
      'tasks',
      async () => accounts.tasks,
      async () => 'test',
      signal,
      async (url, init) => {
        if (init.method === 'POST') {
          writes++
          assert.deepEqual(JSON.parse(init.body), payload(draft, Date.now()))
          return Response.json({ id: 'created1' })
        }
        checks++
        assert.equal(init.method, 'GET')
        return Response.json({ id: 'created1', title: draft.text, due: draft.day, status: 'needsAction' })
      },
      undefined,
      true,
    )
  const ask = () =>
    Alert.alert(
      'Add a task',
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: () => {
            result = write()
          },
        },
      ],
      undefined,
      undefined,
      review,
    )
  ask()
  decideDialog(currentDialog(), 0)
  assert.equal(writes, 0)
  ask()
  const pending = currentDialog()
  decideDialog(pending, 1)
  decideDialog(pending, 1)
  assert.equal(await result, 'saved')
  assert.deepEqual([writes, checks], [1, 1])
  session.end()
})

test('timeline preserves real times, retry attempts, questions, and only confirmed receipts', () => {
  let events = []
  const add = (state, at, label = 'Search', receipt) => {
    events = checkpoint(events, { state, at, label, source: 'gmail', receipt })
  }
  add('working', 0)
  add('issue', 200, 'Check the result', 'email')
  add('working', 410)
  add('done', 630)
  add('review', 635, 'Which one should I use?')
  assert.deepEqual(
    events.map((e) => e.state),
    ['issue', 'done', 'review'],
  )
  assert.equal(events[0].receipt, undefined)
  assert.equal(events[1].ended, 630)
  add('working', 710, 'Save draft')
  add('done', 811, 'Done', 'draft')
  assert.deepEqual(
    events.map((e) => e.label),
    ['Search', 'Search', 'Save draft'],
  )
  assert.equal(events[2].receipt, 'draft')
  add('working', 1000, 'Plan with my apps')
  add('review', 1200, 'What would you like to do?')
  assert.equal(events.at(-2).state, 'done')
  assert.equal(events.at(-1).state, 'review')
})

test('direct writes open one review, search and setup requests do not enter the direct write path', () => {
  for (const q of [
    'Post to Slack #club saying the notes are ready',
    'Create a Google Calendar event for group study tomorrow at 6 pm',
    'Add a task to Google Tasks to submit my lab report tomorrow',
  ]) {
    const tool = route(q)
    assert.equal(directWriteReview(tool, tool.external), true, q)
    assert.ok(payload(tool.external, now))
    assert.equal(directWriteReview({ ...tool, status: 'saved' }, tool.external), false)
    assert.equal(directWriteReview(tool, { ...tool.external }), false)
  }
  assert.equal(
    route('Add a task to Google Tasks to submit my lab report tomorrow').external.text,
    'submit my lab report',
  )
  for (const q of [
    'Show my Gmail emails',
    'Open Google Drive',
    'Check my calendar',
    'Show my Slack messages',
  ]) {
    const tool = route(q)
    assert.equal(directWriteReview(tool, tool.external), false)
  }
  assert.equal(reviewFacts(route('Post to Slack #club saying the notes are ready').external).kind, 'deliver')
  assert.equal(reviewFacts({ app: 'gmail', google: { kind: 'mail', send: false } }).kind, 'save')
  assert.equal(reviewFacts({ app: 'drive', google: { kind: 'share' } }).kind, 'share')
})

test('natural English and Hindi lookups still require a fresh read grant', () => {
  for (const [text, app] of [
    ['What did I miss on Slack?', 'slack'],
    ['Look up my Google Drive files about physics', 'drive'],
    ['Any new emails?', 'gmail'],
    ['मेरा कैलेंडर दिखाओ', 'calendar'],
    ['मेरे जीमेल के ईमेल दिखाओ', 'gmail'],
    ['मेरे स्लैक के संदेश दिखाओ', 'slack'],
    ['मेरे गूगल टास्क दिखाओ', 'tasks'],
  ]) {
    const tool = route(text)
    assert.equal(tool?.external?.app, app, text)
    assert.ok(tool.external.lookup)
    const session = sessionReads()
    session.offer(tool, now)
    const req = session.take(
      tool,
      { [app]: { id: 'a', label: 'student', twoWay: true, channel: app === 'slack' ? '#club' : undefined } },
      now,
    )
    assert.equal(req?.permitted, false, text)
    session.end()
    assert.equal(req.valid(now), false)
    assert.equal(connectedProposal(text, 3, now), undefined)
  }
  for (const q of ['How does Slack work?', 'I like the Gmail logo', 'Tell me about the water cycle'])
    assert.equal(route(q), undefined)
})
