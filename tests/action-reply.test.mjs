import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionReply, receiptFor, statusReply, showStarters } from '../src/services/actionReply.ts'
import { recentChat } from '../src/model.ts'

const t = (x) => x
const tool = { type: 'tool', key: 'connected', goal: 'private goal' }
const event = (receipt, source = 'drive') => ({ at: 1, source, receipt, state: 'done' })
const slides = event(receiptFor({ app: 'drive', google: { kind: 'create', format: 'slides' } }), 'slides')
const link = 'https://drive.google.com/open?id=test'
const post = event(receiptFor({ app: 'slack', text: link, workflow: { link } }), 'slack')
const reply = (status, ...activity) => actionReply({ ...tool, status, activity }, t, 1)
test('status follows actual writes, never the requested steps, guesses or unfinished work', () => {
  assert.equal(reply(undefined, slides), '')
  assert.equal(reply('saved', slides, post), 'I created the presentation and posted its link on Slack.')
  assert.equal(reply('dismissed', slides), 'I created the presentation in Google Slides. I stopped here.')
  assert.doesNotMatch(reply('unknown', slides, { ...post, state: 'issue' }), /posted|private goal|https:/)
  assert.match(reply('unknown', slides), /couldn’t confirm/)
  assert.equal(reply('dismissed', { source: 'gmail', state: 'done', label: 'Search' }), 'I stopped here.')
  assert.equal(receiptFor({ app: 'slack', text: 'Other message', workflow: { link } }), 'slack')
  assert.equal(receiptFor({ app: 'drive', lookup: {} }), undefined)
})
test('saving a draft, sending, editing, sharing, and adding a plan have distinct replies', () => {
  const mail = (send) =>
    reply('saved', event(receiptFor({ app: 'gmail', google: { kind: 'reply', send } }), 'gmail'))
  assert.match(mail(false), /draft.*hasn’t been sent/)
  assert.equal(mail(true), 'I sent the email.')
  assert.match(reply('saved', event(receiptFor({ app: 'drive', google: { kind: 'edit' } }))), /edits/)
  assert.match(reply('saved', event(receiptFor({ app: 'drive', google: { kind: 'share' } }))), /shared/)
  assert.equal(actionReply({ type: 'plan', status: 'saved' }, t, 1), 'I added your plan to My day.')
  assert.equal(actionReply({ type: 'plan', status: 'removed' }, t, 1), 'My day · Removed')
  assert.equal(
    actionReply({ type: 'tool', key: 'complete', status: 'saved' }, t, 1),
    'I marked the task as done.',
  )
})
test('immediate status questions stay local without a new action or an extra history turn', () => {
  const last = {
    mine: false,
    text: 'Plan with my apps',
    action: { ...tool, activity: [slides, post], status: 'saved' },
  }
  for (const text of ['Done', 'Done?', 'Did you send it?', 'Is it done?', 'what happened']) {
    assert.equal(statusReply(text, last, t, 1), reply('saved', slides, post))
  }
  assert.equal(statusReply('Send it again', last, t, 1), '')
  assert.equal(statusReply('Done?', { mine: false, text: 'hello' }, t, 1), '')
  assert.equal(statusReply('Done?', { ...last, action: tool }, t, 1), '')
  assert.deepEqual(
    recentChat([
      { mine: true, text: 'Voice' },
      last,
      { mine: true, remote: true, text: 'hi' },
      { mine: false, remote: true, text: 'hello' },
    ]),
    ['hi', 'hello'],
  )
})
test('starter chips leave the active conversation except for guided-only age groups', () => {
  for (const level of [2, 3, 4, 5, 6, 7]) {
    assert.equal(showStarters(level, 0), true)
    assert.equal(showStarters(level, 2), false)
  }
  assert.equal(showStarters(0, 4), true)
  assert.equal(showStarters(1, 4), true)
})
test('all 36 language rows include plan, stop, unknown and multi-step confirmations', () => {
  const rows = JSON.parse(readFileSync(new URL('../src/data/agent-copy.json', import.meta.url)))
  assert.equal(rows.length, 36)
  for (const row of rows) {
    assert.equal(row.length, rows[0].length)
    assert.ok(row.every((label) => label.trim()))
    const translate = (key) => row[rows[0].indexOf(key)] || key
    assert.equal(
      actionReply({ ...tool, status: 'saved', activity: [slides, post] }, translate, 2),
      row.at(-1),
    )
  }
})
