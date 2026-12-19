import assert from 'node:assert/strict'
import test from 'node:test'
import { connectedProposal } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { directReview } from '../src/services/guidedReview.ts'

// Routing only. A candidate app sequence never counts as a provider receipt.
const cases = [
  ['gmail', 'Show unread emails in Gmail'],
  ['gmail', 'Find internship emails'],
  ['gmail', 'Draft an email to sam@example.org about a lab absence'],
  ['gmail', 'Send an email to sam@example.org with subject Lab and body I am late'],
  ['calendar', 'What do I have on my calendar tomorrow?'],
  ['calendar', 'Create a Google Calendar event for group study tomorrow at 6 pm'],
  ['calendar', 'Move my Google Calendar event to Friday at 4 pm'],
  ['tasks', 'List my pending Google Tasks'],
  ['tasks', 'Add a task to Google Tasks to submit my report tomorrow'],
  ['tasks', 'Complete my Google Task called lab work'],
  ['slack', 'What did I miss on Slack?'],
  ['slack', 'Post to Slack #club saying the notes are ready'],
  ['slack', 'Edit my Slack message'],
  ['drive', 'Look up my Google Drive files about physics'],
  ['drive', 'Find my college timetable in Drive'],
  ['docs', 'Create a Google Doc on climate change'],
  ['sheets', 'Make a revision tracker in Google Sheets'],
  ['slides', 'Create a Google Slides deck about renewable energy'],
  ['gmail>tasks', 'Search Gmail for Nibloft trigger test and create a Google Task'],
  ['gmail>slides>slack', 'Search Gmail for exam dates then make a presentation and share it on Slack'],
  ['slack>calendar', 'Read my Slack messages and create a calendar event tomorrow at 6 pm'],
  ['drive>slack', 'Find my file in Drive and share it on Slack'],
  ['sheets>slack', 'Make a revision tracker in Google Sheets and share it on Slack'],
  ['calendar>tasks', 'Show my calendar and turn it into a Google Task'],
]
for (const [index, [expected, query]] of cases.entries()) {
  test('chat and final call transcript route example ' + (index + 1) + ' to ' + expected, () => {
    const now = Date.now()
    const typed = connectedProposal(query, 5, now)
    const spoken = voiceProposal(
      query,
      { level: 5, t: (s) => s, tasks: [], intent: 'talk', listening: false },
      now,
    )
    for (const tool of [typed, spoken]) {
      assert.equal(tool?.key, 'connected', query)
      const draft = directReview(tool, now) ?? tool.external
      const route =
        draft.workflow?.steps.map((step) => step.format || step.app).join('>') ??
        draft.google?.format ??
        draft.app
      assert.equal(route, expected, query)
      assert.equal(tool.status, undefined)
      assert.equal(tool.activity, undefined)
    }
  })
}
