import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { connectedProposal, blank, readApproved, submit, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { googleRead, validSearch, driveLink } from '../src/services/googleReads.ts'
import { transfer, summarize } from '../src/services/digest.ts'
const now = Date.now()
const ctx = {
  level: 5,
  t: (s) => s,
  briefing: '',
  tasks: [],
  intent: '',
  listening: false,
  memoryReady: true,
}
const signal = new AbortController().signal
const requestNever = () => {
  throw Error('unexpected request')
}
const accountId = 'a'.repeat(64)
const me = async () => ({ id: accountId })
const read = (draft, req, account = me) =>
  readApproved(draft, accountId, account, async () => 'short', signal, requestNever, req)
const meta = {
  id: 'abc',
  internalDate: String(now),
  payload: {
    headers: [
      { name: 'Subject', value: 'Lab report' },
      { name: 'From', value: 'Ada <ada@example.org>' },
    ],
  },
}
const email = { id: 'abc', app: 'gmail', accountId, expires: now + 60000 }
const encode = (text) => Buffer.from(text).toString('base64url')
test('English chat and final voice transcripts propose the same scoped search with no write', () => {
  for (const [q, app, query, destination] of [
    ['Read my unread emails', 'gmail', 'is:unread'],
    ['Find emails from alex@gmail.com', 'gmail', 'from:alex@gmail.com'],
    ['Search Gmail for in:inbox is:unread', 'gmail', 'in:inbox is:unread'],
    ['Read my Gmail inbox', 'gmail', ''],
    ['Find my Drive file called Biology', 'drive', 'Biology'],
    ['Find my lab report in Google Drive', 'drive', 'lab report'],
    ['Show my recent files', 'drive', ''],
    ['Share a Drive file in Slack #class', 'drive', '', 'slack'],
    ['Turn an email into a Google Task', 'gmail', '', 'tasks'],
    ['Create a calendar event from a Gmail email', 'gmail', '', 'calendar'],
    ['Find my notes in Drive and post to Slack #lab', 'drive', 'notes', 'slack'],
    ['Read my emails and make a Google Task', 'gmail', '', 'tasks'],
    ['Search Gmail for receipts and create a Google Task', 'gmail', 'receipts', 'tasks'],
  ]) {
    const result = connectedProposal(q, 5, now)
    assert.equal(result?.external?.app, app, q)
    assert.equal(result.external.lookup.query, query, q)
    assert.equal(result.external.transferTo, destination, q)
    assert.deepEqual(voiceProposal('Hey Zippy, ' + q, ctx, now), result, q)
    assert.equal(payload(result.external, now), undefined)
    assert.equal(connectedProposal(q, 4, now), undefined)
  }
  assert.equal(
    connectedProposal('Find my notes in Drive and post to Slack #lab', 5, now).external.channel,
    '#lab',
  )
  assert.equal(connectedProposal('Show my emails, tasks and Slack', 5, now).key, 'brief')
  assert.equal(
    connectedProposal('Post to Slack #lab: check your email', 5, now).external.text,
    'check your email',
  )
})
test('inbox requests list IDs and five subject/sender headers only, never message bodies', async () => {
  const urls = []
  const rows = await read(blank('gmail'), async (url, init) => {
    const u = new URL(url)
    urls.push(u)
    assert.equal(u.origin, 'https://gmail.googleapis.com')
    assert.equal(init.method, undefined)
    assert.equal(init.redirect, 'error')
    if (!u.searchParams.has('format'))
      return Response.json({ messages: Array.from({ length: 8 }, (_, i) => ({ id: 'id' + i })) })
    assert.equal(u.searchParams.get('format'), 'metadata')
    assert.deepEqual(u.searchParams.getAll('metadataHeaders'), ['Subject', 'From'])
    return Response.json({ ...meta, id: u.pathname.split('/').pop() })
  })
  assert.equal(urls.length, 6)
  assert.equal(urls[0].searchParams.get('q'), 'in:inbox')
  assert.equal(rows.length, 5)
  assert.equal(rows[0].sender, 'Ada <ada@example.org>')
  assert.equal(rows[0].body, undefined)
  const report = summarize('gmail', accountId, rows, now)
  assert.equal(report.rows.length, 3)
  assert.ok(!JSON.stringify(report).includes('ada@example.org'))
})
test('only the selected unexpired email can be read, with plain text preferred over HTML and attachments', async () => {
  const detail = { ...blank('gmail'), lookup: { message: email } }
  const [row] = await read(detail, async (url) => {
    assert.match(url, /\/abc\?format=full/)
    return Response.json({
      ...meta,
      payload: {
        mimeType: 'multipart/mixed',
        headers: meta.payload.headers,
        parts: [
          { mimeType: 'text/plain', filename: 'extra.txt', body: { data: encode('attachment') } },
          { mimeType: 'text/html', body: { data: encode('<img src="https://tracker.example">Hidden') } },
          { mimeType: 'text/plain', body: { data: encode('Meet tomorrow नमस्ते 🪴') } },
        ],
      },
    })
  })
  assert.equal(row.body, 'Meet tomorrow नमस्ते 🪴')
  for (const patch of [{ id: '../other' }, { accountId: 'other' }, { expires: now - 1 }, { app: 'drive' }]) {
    await assert.rejects(
      read({ ...detail, lookup: { message: { ...email, ...patch } } }, requestNever),
      /stale|message/,
    )
  }
  await assert.rejects(
    read(detail, async () => Response.json({ ...meta, id: 'other' })),
    /changed/,
  )
  const draft = transfer('gmail', row, 'tasks', now)
  assert.equal(draft.text, 'Lab report')
  assert.ok(!JSON.stringify(draft).includes('tomorrow'))
  assert.ok(!JSON.stringify(summarize('gmail', accountId, [row], now)).includes('tomorrow'))
})
test('HTML content is displayed as text, active content and credentials are excluded', async () => {
  const body = async (html) =>
    (
      await read({ ...blank('gmail'), lookup: { message: email } }, async () =>
        Response.json({ ...meta, payload: { mimeType: 'text/html', body: { data: encode(html) } } }),
      )
    )[0].body
  assert.equal(await body('<style>bad</style><p>Lunch &amp; tea</p><script>hide()</script>'), 'Lunch & tea')
  assert.equal(await body('<b>Your verification code is 123456</b>'), '')
  assert.equal(validSearch('otp: 123456'), false)
  assert.equal(validSearch('a\nb'), false)
})
test('Drive query stays a literal file name, links use verified IDs and no Drive permissions change', async () => {
  const name = "Sam's " + String.fromCharCode(92) + ' plans'
  const [file] = await read({ ...blank('drive'), lookup: { query: name } }, async (url) => {
    const u = new URL(url)
    assert.equal(u.pathname, '/drive/v3/files')
    assert.equal(u.searchParams.get('q'), "trashed = false and name contains 'Sam\\'s \\\\ plans'")
    assert.equal(u.searchParams.get('pageSize'), '15')
    assert.doesNotMatch(u.searchParams.get('fields'), /content|owner|permission/i)
    return Response.json({
      files: [
        { id: 'unsafe/../../', name: 'bad' },
        {
          id: 'good-file',
          name: 'Study',
          webViewLink: 'https://bad.invalid',
          mimeType: 'application/pdf',
          modifiedTime: new Date().toISOString(),
        },
      ],
    })
  })
  assert.equal(file.kind, 'pdf')
  assert.equal(file.editable, false)
  const draft = transfer('drive', file, 'slack', now)
  assert.equal(draft.text, 'Study https://drive.google.com/open?id=good-file')
  assert.throws(() => driveLink('a&bad=1'))
  const query = transfer('drive', file, 'gmail', now)
  assert.equal(query.lookup.query, 'Study')
  assert.equal(payload(query, now), undefined)
})
test('identity changes abort reads and crafted Gmail or Drive updates never reach a provider', async () => {
  let checked = 0
  await assert.rejects(
    read(blank('drive'), requestNever, async () => ({ id: checked++ ? 'different' : accountId })),
    /review/,
  )
  for (const app of ['drive', 'gmail']) {
    const d = { ...blank(app), lookup: undefined, text: 'attempt' }
    assert.equal(payload(d, now), undefined)
    await assert.rejects(submit(d, accountId, me, requestNever, signal, requestNever), /readonly/)
  }
  await assert.rejects(
    googleRead('drive', { message: email }, accountId, 'token', signal, requestNever),
    /scope/,
  )
  const labels = JSON.parse(readFileSync('src/data/google-copy.json'))
  assert.equal(labels.length, 36)
  assert.ok(labels.every((row) => row.length === 8 && row.every(Boolean)))
})
