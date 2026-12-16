import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectedProposal } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { canReadSingle, directReview, freezeReview, prepareMailStep } from '../src/services/guidedReview.ts'
import { afterSave, verifyFlow } from '../src/services/workflows.ts'
import { shouldCompose } from '../src/services/agentPlans.ts'

const now = Date.now()
const q = 'Read my email about the campus fair and create a presentation from it and share it on Slack'
const tool = connectedProposal(q, 5, now)
const accounts = {
  gmail: { id: 'mail1', twoWay: true },
  drive: { id: 'drive1', twoWay: true },
  slack: { id: 'slack1', twoWay: true },
}
const row = {
  app: 'gmail',
  accountId: 'mail1',
  id: 'one',
  sender: 'student@example.org',
  text: 'Campus fair',
  expires: now + 300000,
}
const flow = () => freezeReview(directReview(tool), accounts)
test('Clear chat and voice requests open a read review directly, without running a tool', () => {
  const spoken = voiceProposal(q, { level: 5, t: (x) => x, tasks: [], intent: 'talk', listening: false }, now)
  assert.deepEqual(directReview(spoken), directReview(tool))
  assert.equal(canReadSingle(flow()), true)
  assert.equal(canReadSingle({ ...flow(), lookup: { query: '' } }), false)
  assert.equal(directReview({ ...tool, status: 'saved' }), undefined)
  assert.equal(directReview({ ...tool, goal: undefined }), undefined)
  assert.equal(
    directReview({
      ...tool,
      external: { ...flow(), workflow: { ...flow().workflow, occurrence: 'scheduled' } },
    }),
    undefined,
  )
})
test('One approved message becomes an editable file draft. Only a verified creation yields a link.', async () => {
  const draft = flow()
  const calls = []
  const next = await prepareMailStep(
    draft,
    row,
    row.accountId,
    async (d) => {
      calls.push(d.lookup)
      await verifyFlow(d, async (k) => accounts[k], now)
      return [{ ...row, body: 'Arrival is at nine. Bring your poster.' }]
    },
    () => now,
  )
  assert.deepEqual(calls, [
    { message: { id: 'one', app: 'gmail', expires: row.expires, accountId: 'mail1' } },
  ])
  assert.equal(next.google.format, 'slides')
  assert.match(next.google.body, /Bring your poster/)
  assert.equal(next.workflow.guided, true)
  assert.throws(() => afterSave(next, 'drive1', now))
  const post = afterSave(next, 'drive1', now, 'file-123')
  assert.equal(post.text, 'https://drive.google.com/open?id=file-123')
  assert.equal(shouldCompose(post), false)
  await assert.rejects(() =>
    verifyFlow(post, async (k) => (k === 'slack' ? { id: 'other' } : accounts[k]), now),
  )
})
test('Expired, wrong-account and changed emails cannot advance a workflow', async () => {
  const draft = flow()
  for (const change of [{ sender: 'other' }, { text: 'other' }, { id: 'other' }, { accountId: 'other' }]) {
    await assert.rejects(
      prepareMailStep(
        draft,
        row,
        row.accountId,
        async () => [{ ...row, body: 'Some text', ...change }],
        () => now,
      ),
      /stale/,
    )
  }
  const invalid = async () => assert.fail('unexpected read')
  await assert.rejects(
    prepareMailStep(draft, row, 'other', invalid, () => now),
    /stale/,
  )
  await assert.rejects(
    prepareMailStep(draft, row, row.accountId, invalid, () => row.expires),
    /stale/,
  )
})
