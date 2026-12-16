import { test } from 'node:test'
import assert from 'node:assert/strict'
import { voiceProposal } from '../src/services/callActions.ts'
import { localAction, parseAction } from '../src/services/actions.ts'
import { connectedProposal, payload, submit, blank } from '../src/services/connected.ts'
const now = +new Date(2027, 0, 3, 8)
const typed = (text) => connectedProposal(text, 5, now)
const voice = (text, extra = {}) =>
  voiceProposal(
    text,
    { level: 5, t: (s) => s, tasks: [], briefing: '', listening: false, intent: '', ...extra },
    now,
  )
test('typed and live call commands offer identical editable drafts before local tasks', () => {
  for (const text of [
    'Add lunch tomorrow at 4 pm to Google Calendar',
    'Add a task Buy milk to Google Tasks tomorrow',
    'Post to Slack: Lab starts at noon',
    'Connect Slack',
  ]) {
    const action = typed(text)
    assert.equal(action.key, 'connected')
    assert.deepEqual(action, voice(text))
  }
  assert.equal(typed('Add a task Buy milk to Google Tasks tomorrow').external.text, 'Buy milk')
  assert.equal(typed('Post to Slack: Lab starts at noon').external.text, 'Lab starts at noon')
  const event = voice(
    'Hey Folio, schedule a Google Calendar event for lunch tomorrow at four pm for 45 minutes.',
  ).external
  assert.deepEqual(event, { app: 'calendar', day: '2027-01-04', text: 'lunch', clock: '16:00', minutes: 45 })
  assert.equal(localAction('add task read', now).type, 'plan')
  assert.throws(() => parseAction({ type: 'tool', key: 'connected' }, now))
})
test('no ambient approval, untrusted data, listening mode or school stages', () => {
  for (const input of [
    'yes',
    'go ahead',
    'tell me about Slack',
    'Slack: my password is nope',
    'Slack: https://hooks.slack.com/services/a/b/c',
  ])
    assert.equal(typed(input), undefined)
  for (const level of [0, 1, 2, 3, 4, 8])
    assert.equal(connectedProposal('send to Slack: hi', level, now), undefined)
  for (const extra of [{ listening: true }, { level: 2 }, { intent: 'danger' }])
    assert.equal(voice('send to Slack: hi', extra), undefined)
})
test('calendar dates, duration, privacy and date-only tasks', () => {
  const d = typed('Google Calendar: Jam tomorrow at 11:15 pm for 1 hour').external
  const body = payload(d, now)
  assert.equal(body.visibility, 'private')
  assert.equal(body.summary, 'Jam')
  assert.equal(+new Date(body.end.dateTime) - Date.parse(body.start.dateTime), 3600000)
  for (const override of [
    { day: '2026-02-29' },
    { day: '' },
    { minutes: 0 },
    { clock: '26:00' },
    { day: '2026-12-01' },
    { text: 'otp: 56392' },
  ])
    assert.equal(payload({ ...d, ...override }, now), undefined)
  assert.deepEqual(payload(typed('Google Tasks: Buy paper tomorrow').external, now), {
    title: 'Buy paper',
    due: '2027-01-04T00:00:00.000Z',
  })
})
const account = {
  id: 'test',
  channel: '#lab',
  label: 'Test · #lab',
  handle: 'https://hooks.slack.com/services/test/team/demo',
}
const draft = typed('Post to Slack #lab: Meet at noon').external
const send = (d, request, override = {}, signal = new AbortController().signal) =>
  submit(
    d,
    'test',
    async () => ({ ...account, ...override }),
    async () => 'short',
    signal,
    request,
  )
test('approved write rechecks account and channel, refuses mentions, does not retry ambiguous writes', async () => {
  let count = 0
  const lost = async () => {
    count++
    throw Error()
  }
  for (const change of [{ id: 'other' }, { channel: '#other' }, { handle: 'https://other.invalid' }])
    await assert.rejects(send(draft, lost, change))
  for (const text of ['@channel', '<!here>', '<@abc>', 'xoxb-abcdefgh'])
    await assert.rejects(send({ ...draft, text }, lost))
  await assert.rejects(send(draft, lost, {}, AbortSignal.abort()))
  assert.equal(count, 0)
  assert.equal(await send(draft, lost), 'unknown')
  assert.equal(count, 1)
})
test('only the reviewed fields go to fixed providers and receipts determine success', async () => {
  const writes = []
  const capture = async (url, options) => {
    writes.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return url === account.handle ? new Response('ok') : Response.json({ id: '123' })
  }
  assert.equal(await send(draft, capture), 'saved')
  assert.equal(writes[0].headers.Authorization, undefined)
  assert.deepEqual(writes[0].body.blocks[0].text, { type: 'plain_text', text: 'Meet at noon', emoji: false })
  assert.equal(await send({ ...blank('tasks'), text: 'Paper' }, capture), 'saved')
  assert.equal(writes[1].headers.Authorization, 'Bearer short')
  assert.equal(writes[1].url, 'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks')
  assert.deepEqual(writes[1].body, { title: 'Paper' })
  assert.equal(
    await send({ ...blank('calendar'), text: 'Jam', day: '2099-03-01', clock: '17:00' }, capture),
    'saved',
  )
  assert.equal(
    writes[2].url,
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none',
  )
  assert.equal(await send(draft, async () => new Response('', { status: 403 })), 'rejected')
})
