const test = require('node:test')
const assert = require('node:assert/strict')
const { safePlan, planningMessages } = require('../app-plan.cjs')
const { slackAction } = require('../slack.cjs')

test('Planning returns only a closed sequence, with no provider arguments or history', () => {
  const messages = planningMessages('Plan a workshop', ['gmail_read', 'calendar'])
  assert.equal(messages.length, 2)
  assert.equal(messages[1].content, 'Plan a workshop')
  assert.equal(planningMessages('draft', ['private@example.org']), undefined)
  assert.equal(safePlan('["read_gmail","slides","post_slack"]'), '["read_gmail","slides","post_slack"]')
  for (const raw of [
    '["task","read_gmail"]',
    '[{"name":"send_email"}]',
    '["event","event"]',
    '["delete"]',
    'hello',
  ])
    assert.equal(safePlan(raw), '[]')
})
test('Slack verifies returned channel, timestamp and the plain text block without reposting', async () => {
  const input = { op: 'post', text: 'Slides', verify: true }
  const grant = { token: 'fake', channel: 'C1', bot: 'U1' }
  for (const [channel, ts, text, expected] of [
    ['C1', '1800000000.123456', 'Slides', 'saved'],
    ['C2', '1800000000.123456', 'Slides', 'unknown'],
    ['C1', 'bad', 'Slides', 'unknown'],
    ['C1', '1800000000.123456', 'Other', 'unknown'],
  ]) {
    let calls = 0
    const r = await slackAction(
      input,
      grant,
      async () => {
        calls++
        return Response.json({
          ok: true,
          channel,
          ts,
          message: { blocks: [{ text: { type: 'plain_text', text } }] },
        })
      },
      new AbortController().signal,
    )
    assert.equal(calls, 1)
    assert.equal(r.status, expected)
  }
})
