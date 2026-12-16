import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { connectedProposal, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import {
  freshWork,
  prepareGoogle,
  writeGoogle,
  validWork,
  validRecipient,
} from '../src/services/googleWrites.ts'
const now = Date.now()
const profile = {
  level: 5,
  t: (s) => s,
  briefing: '',
  tasks: [],
  intent: '',
  listening: false,
  memoryReady: true,
}
const account = { id: 'device', label: 'test@example.org', twoWay: true }
const source = {
  id: 'abc',
  accountId: 'device',
  text: 'Lab',
  app: 'drive',
  expires: now + 300000,
  version: '44',
}
const file = {
  id: 'abc',
  name: 'Lab',
  ownedByMe: true,
  isAppAuthorized: true,
  version: '44',
  shared: true,
  size: '3',
  mimeType: 'text/plain',
  capabilities: { canEdit: true, canShare: true },
}
const credentials = (request) => ({ request, access: 'short', signal: new AbortController().signal })
const fresh = async () => account
const letter = {
  ...freshWork('mail'),
  to: 'amy@example.org',
  title: 'Résumé 你好',
  body: 'Hello 🌍\nThanks!',
}
const none = () => {
  throw Error('unexpected network')
}
const typed = (q) => connectedProposal(q, 5, now)?.external
test('explicit email fields keep subject, message punctuation and recipient separate', () => {
  const body = 'Can we move the meeting to 4:30?'
  for (const request of [
    'Send email to amy@example.org, give subject about Project update and body ' + body,
    'Send an email to amy@example.org, subject: Project update, body: ' + body,
    'Email amy@example.org about Project update saying ' + body,
  ]) {
    const proposal = typed(request)
    assert.deepEqual(proposal.google, {
      kind: 'mail',
      to: 'amy@example.org',
      title: 'Project update',
      body,
      send: true,
    })
    assert.deepEqual(voiceProposal(request, profile, now)?.external, proposal)
    assert.equal(payload(proposal, now), undefined)
  }
  assert.equal(
    typed('Draft an email to amy@example.org subject Notes body Keep saying hello to everybody.').google.body,
    'Keep saying hello to everybody.',
  )
})
test('both chat and live voice return editable proposals with no executable generic payload', () => {
  for (const [q, kind] of [
    ['Draft an email to amy@example.org about exam dates', 'mail'],
    ['Send an email to amy@example.org subject Lab saying Hello', 'mail'],
    ['Reply to the email from amy@example.org saying Yes', 'reply'],
    ['Create a file in Google Drive called Lab with text Study', 'create'],
    ['Edit my Drive file Lab', 'edit'],
    ['Share my Drive file Lab with amy@example.org', 'share'],
  ]) {
    const d = typed(q)
    assert.equal(d?.google?.kind, kind, q)
    assert.equal(payload(d, now), undefined)
    assert.deepEqual(voiceProposal('Hey Inky, ' + q, profile, now)?.external, d, q)
    assert.equal(connectedProposal(q, 4, now), undefined)
  }
  assert.equal(
    typed('Reply to an email from amy@example.org saying Yes').lookup.query,
    'from:amy@example.org',
  )
  assert.equal(typed('Share my Drive file Lab with amy@example.org').lookup.query, 'Lab')
  assert.equal(typed('Share a Drive file on Slack').transferTo, 'slack')
  assert.equal(typed('Create a file in Google Drive called Lab with text Study').google.body, 'Study')
  assert.equal(typed('Send an email to amy@example.org and ben@example.org saying Hi').google.to, '')
  assert.equal(typed('Send an email to amy@example.org subject Lab saying Hello').google.send, true)
  assert.equal(typed('Draft an email to amy@example.org about exam dates').google.send, false)
  const labels = JSON.parse(readFileSync('src/data/write-copy.json'))
  assert.equal(labels.length, 36)
  assert.ok(labels.every((row) => row.length === 15 && row.every(Boolean)))
})
test('Gmail draft and direct send use distinct endpoints and UTF-8 MIME', async () => {
  for (const send of [false, true]) {
    let count = 0
    const ok = await writeGoogle(
      'gmail',
      { ...letter, send },
      account,
      credentials(async (url, opts) => {
        count++
        assert.equal(
          url,
          'https://gmail.googleapis.com/gmail/v1/users/me/' + (send ? 'messages/send' : 'drafts'),
        )
        assert.equal(opts.method, 'POST')
        assert.equal(opts.redirect, 'error')
        const data = JSON.parse(opts.body)
        const { raw } = send ? data : data.message
        assert.match(raw, /^[\w-]+$/)
        const [header, body] = Buffer.from(raw, 'base64url').toString().split('\r\n\r\n')
        assert.match(header, /^To: amy@example.org\r\nSubject: =\?UTF-8\?B\?/)
        assert.equal(Buffer.from(body, 'base64').toString(), 'Hello 🌍\r\nThanks!')
        return Response.json({ id: 'message' })
      }),
      fresh,
    )
    assert.equal(ok, 'saved')
    assert.equal(count, 1)
  }
})
test('reply uses the selected thread, visible reply address and reference chain only', async () => {
  const row = { ...source, app: 'gmail', sender: 'Amy <amy@example.org>' }
  const reply = await prepareGoogle(
    { ...freshWork('reply'), body: 'Tomorrow' },
    row,
    account,
    credentials(async (url, init) => {
      assert.equal(init.method, undefined)
      assert.match(url, /messages\/abc\?format=metadata/)
      const fields = {
        'Reply-To': 'Lab <lab@example.org>',
        From: row.sender,
        Subject: 'Lab',
        'Message-ID': '<one@example.org>',
        References: '<zero@example.org>',
        Cc: 'cc@example.org',
      }
      return Response.json({
        id: 'abc',
        threadId: 'thread1',
        payload: { headers: Object.entries(fields).map(([name, value]) => ({ name, value })) },
      })
    }),
  )
  assert.equal(reply.to, 'lab@example.org')
  assert.equal(validWork({ ...reply, to: 'other@example.org' }, 'gmail', account.id, now), false)
  const status = await writeGoogle(
    'gmail',
    { ...reply, send: true },
    account,
    credentials(async (url, opts) => {
      const message = JSON.parse(opts.body)
      assert.equal(message.threadId, 'thread1')
      const mime = Buffer.from(message.raw, 'base64url').toString()
      assert.match(mime, /In-Reply-To: <one@example.org>\r\nReferences: <zero@example.org> <one@example.org>/)
      assert.doesNotMatch(mime, /cc@example.org|amy@example.org/)
      return Response.json({ id: 'message' })
    }),
    fresh,
  )
  assert.equal(status, 'saved')
})
test('invalid recipients, unsafe headers, missing grants, revocation, expiry and cancellation fail closed', async () => {
  for (const to of [
    'a',
    'a@example.org, b@example.org',
    'x@example.org\r\nBcc: x@y.com',
    'a@foo',
    'A <x@y.com>',
  ])
    assert.equal(validRecipient(to), false)
  for (const patch of [
    { to: 'x@y.com\nBcc: a@b.co' },
    { title: 'Lab\nCc: hidden@example.org' },
    { body: 'OTP: 123456' },
    { body: '' },
    { to: '', send: true },
  ]) {
    assert.equal(validWork({ ...letter, ...patch }, 'gmail', account.id, now), false)
  }
  await assert.rejects(
    writeGoogle('gmail', letter, { ...account, twoWay: false }, credentials(none), fresh),
    /review/,
  )
  await assert.rejects(
    writeGoogle('gmail', letter, account, credentials(none), async () => ({ ...account, id: 'other' })),
    /stale/,
  )
  await assert.rejects(
    writeGoogle('gmail', letter, account, { ...credentials(none), signal: AbortSignal.abort() }, fresh),
    /review/,
  )
  await assert.rejects(
    prepareGoogle(freshWork('edit'), { ...source, expires: 1 }, account, credentials(none)),
    /stale/,
  )
})
test('a new file is a single multipart upload with no permissions or parents', async () => {
  const result = await writeGoogle(
    'drive',
    { ...freshWork('create'), title: 'Lab', body: 'Physics' },
    account,
    credentials(async (url, opts) => {
      assert.match(url, /upload\/drive\/v3\/files\?uploadType=multipart/)
      assert.match(opts.body, /"mimeType":"text\/plain"/)
      assert.match(opts.body, /Physics/)
      assert.doesNotMatch(opts.body, /permissions|parents/)
      return Response.json({ id: 'abc' })
    }),
    fresh,
  )
  assert.equal(result, 'saved')
})
test('Drive edits recheck ownership, version, sharing state and conditional headers', async () => {
  let writes = 0
  function mock(patch = {}) {
    return credentials(async (url, opts) => {
      if (opts.method === 'PATCH') {
        assert.equal(opts.headers['If-Match'], '"v1"')
        assert.equal(opts.body, 'new text')
        writes++
        return Response.json({ id: 'abc' })
      }
      if (url.endsWith('alt=media')) return new Response('old')
      return Response.json({ ...file, ...patch }, { headers: { ETag: '"v1"' } })
    })
  }
  const prepared = await prepareGoogle(freshWork('edit'), source, account, mock())
  assert.equal(prepared.body, 'old')
  assert.equal(validWork(prepared, 'drive', account.id, now), false)
  const changed = { ...prepared, body: 'new text' }
  await assert.rejects(writeGoogle('drive', changed, account, mock({ version: '45' }), fresh), /stale/)
  assert.equal(await writeGoogle('drive', changed, account, mock({ shared: false }), fresh), 'stale')
  for (const patch of [
    { ownedByMe: false },
    { isAppAuthorized: false },
    { mimeType: 'application/pdf' },
    { size: '50000' },
  ]) {
    await assert.rejects(prepareGoogle(freshWork('edit'), source, account, mock(patch)), /unsupported/)
  }
  assert.equal(await writeGoogle('drive', changed, account, mock(), fresh), 'saved')
  assert.equal(writes, 1)
})
test('Drive only invites a specific viewer, never downgrades existing access or shares folders', async () => {
  let posts = 0
  function mock(permissions = []) {
    return credentials(async (url, opts) => {
      if (opts.method === 'POST') {
        assert.match(url, /\/abc\/permissions\?sendNotificationEmail=true/)
        assert.deepEqual(JSON.parse(opts.body), { type: 'user', role: 'reader', emailAddress: letter.to })
        posts++
        return Response.json({ id: 'permission' })
      }
      if (url.includes('/permissions?')) return Response.json({ permissions })
      return Response.json(file)
    })
  }
  const w = await prepareGoogle({ ...freshWork('share'), to: letter.to }, source, account, mock())
  assert.equal(
    await writeGoogle('drive', w, account, mock([{ role: 'writer', emailAddress: letter.to }]), fresh),
    'rejected',
  )
  assert.equal(await writeGoogle('drive', w, account, mock(), fresh), 'saved')
  assert.equal(posts, 1)
  await assert.rejects(
    prepareGoogle(
      w,
      source,
      account,
      credentials(async () => Response.json({ ...file, mimeType: 'application/vnd.google-apps.folder' })),
    ),
    /unsupported/,
  )
})
test('a lost send response is never retried', async () => {
  let attempts = 0
  const result = await writeGoogle(
    'gmail',
    { ...letter, send: true },
    account,
    credentials(async () => {
      attempts++
      throw Error('lost')
    }),
    fresh,
  )
  assert.equal(attempts, 1)
  assert.equal(result, 'unknown')
})
