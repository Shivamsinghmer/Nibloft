import { checkGoogle } from '../src/services/checkResult.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectedProposal, connectedName, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import { prepareGoogle, writeGoogle, validWork } from '../src/services/googleWrites.ts'
import { googleRead } from '../src/services/googleReads.ts'
import {
  formats,
  formatKeys,
  decodeWorkspace,
  selectedPart,
  workspaceURL,
  validNative,
} from '../src/services/workspace.ts'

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
  version: '44',
  ownedByMe: true,
  isAppAuthorized: true,
  shared: true,
  capabilities: { canEdit: true, canShare: true },
}
const samples = {
  docs: {
    documentId: 'abc',
    revisionId: 'rev1',
    body: {
      content: [{ startIndex: 1, endIndex: 5, paragraph: { elements: [{ textRun: { content: 'Lab\n' } }] } }],
    },
  },
  sheets: {
    spreadsheetId: 'abc',
    sheets: [
      {
        properties: { title: 'Sheet1', sheetId: 42 },
        data: [
          {
            rowData: [
              { values: [{ userEnteredValue: { formulaValue: '=1+1' }, formattedValue: '2' }] },
              { values: [{}, { userEnteredValue: { numberValue: 23 } }] },
            ],
          },
        ],
        merges: [{ startRowIndex: 2, endRowIndex: 3, startColumnIndex: 2, endColumnIndex: 4 }],
      },
    ],
  },
  slides: {
    presentationId: 'abc',
    revisionId: 'rev2',
    slides: [
      {
        pageElements: [
          {
            objectId: 'label_1',
            shape: { text: { textElements: [{ paragraphMarker: {} }, { textRun: { content: 'Intro\n' } }] } },
          },
        ],
      },
    ],
  },
}
const commands = {
  docs: ['Create a Google Doc called Lab with text First', 'Edit Google Doc Lab paragraph 1 to Second'],
  sheets: [
    'Create a Google Sheet called Lab with rows Title,Score\nMath,14',
    'Edit Google Sheet Lab cell B2 to 14',
  ],
  slides: [
    'Create Google Slides called Lab with slides Opening\nHello\n\nQuestions\nThanks',
    'Edit Google Slides Lab slide 1 title to New',
  ],
}
const propose = (q) => connectedProposal(q, 5, now)?.external
const creds = (request) => ({ access: 'short', request, signal: new AbortController().signal })
const meta = (format) => ({ ...file, mimeType: formats[format].mime })
const json = (data) => Response.json(data)
const ready = async (format, work, changes = {}) =>
  prepareGoogle(
    work,
    { ...source, format },
    account,
    creds(async (url, opts) => {
      assert.equal(opts.method, undefined)
      if (url.startsWith('https://www.googleapis.com/drive/v3/files/abc?'))
        return json({ ...meta(format), ...changes })
      assert.equal(url, workspaceURL(format, 'abc'))
      return json(samples[format])
    }),
  )
const send = (work, request, current = async () => account) =>
  writeGoogle('drive', work, account, creds(request), current)

for (const format of formatKeys) {
  const service = formats[format]
  const [create, edit] = commands[format]
  const read = 'Read my ' + service.name + ' Lab'
  const share = 'Share ' + service.name + ' Lab with amy@example.org'
  test(format + ' proposals use identical review in chat and final voice transcripts', () => {
    for (const [kind, q] of Object.entries({ create, edit, read, share })) {
      const d = propose(q)
      assert.equal(d.google.kind, kind)
      assert.equal(d.google.format, format)
      assert.equal(connectedName(d), service.name)
      assert.equal(kind === 'create' ? d.google.title : d.lookup.query, 'Lab')
      assert.equal(payload(d, now), undefined)
      assert.equal(connectedProposal(q, 4, now), undefined)
      assert.deepEqual(voiceProposal('Hey Inky, ' + q, profile, now)?.external, d)
    }
  })
  test(format + ' limits metadata by type, then reads only the selected authorized file', async () => {
    const rows = await googleRead(
      'drive',
      propose(read).lookup,
      'device',
      'short',
      new AbortController().signal,
      async (url) => {
        assert.ok(new URL(url).searchParams.get('q').includes("mimeType = '" + service.mime + "'"))
        return json({ files: [meta(format), { ...file, mimeType: 'text/plain' }] })
      },
    )
    assert.equal(rows.length, 1)
    assert.ok(rows[0].canReadNative && rows[0].canEditText && rows[0].canInvite)
    const work = await ready(format, propose(read).google)
    assert.ok(work.preview.blocks.length)
    assert.ok(!validWork(work, 'drive', account.id, now))
    await assert.rejects(
      send(work, () => assert.fail()),
      /review/,
    )
    await assert.rejects(ready(format, propose(read).google, { isAppAuthorized: false }), /unsupported/)
    await assert.rejects(ready(format, propose(read).google, { version: '45' }), /stale/)
    await assert.rejects(ready(format, propose(read).google, { mimeType: 'text/plain' }), /stale/)
  })
  test(format + ' creates native files and only populates the new ID', async () => {
    const work = propose(create).google
    const calls = []
    const result = await send(work, async (url, opts) => {
      assert.equal(opts.method, 'POST')
      calls.push({ url, body: JSON.parse(opts.body) })
      return json(samples[format])
    })
    assert.equal(result, 'saved')
    assert.equal(calls[0].url, service.url)
    if (format === 'sheets') {
      assert.equal(calls.length, 1)
      assert.equal(calls[0].body.sheets[0].data[0].rowData[1].values[1].userEnteredValue.numberValue, 14)
    } else {
      assert.equal(calls.length, 2)
      assert.equal(calls[1].url, service.url + '/abc:batchUpdate')
      const { requests } = calls[1].body
      if (format === 'docs') assert.equal(requests[0].insertText.text, 'First')
      else assert.equal(requests.filter((r) => r.createSlide).length, 2)
    }
  })
  test(format + ' edits exactly the reviewed selection and checks the source again', async () => {
    const w = await ready(format, propose(edit).google)
    const before = selectedPart(w)
    assert.ok(before)
    assert.equal(w.preview.shared, true)
    let writes = 0
    const result = await send(w, async (url, opts) => {
      if (!opts.method) return json(meta(format))
      assert.equal(url, service.url + '/abc:batchUpdate')
      const { requests, writeControl } = JSON.parse(opts.body)
      writes++
      if (format === 'sheets') {
        assert.equal(before.text, '23')
        assert.deepEqual(requests, [
          {
            updateCells: {
              start: { sheetId: 42, rowIndex: 1, columnIndex: 1 },
              fields: 'userEnteredValue',
              rows: [{ values: [{ userEnteredValue: { numberValue: 14 } }] }],
            },
          },
        ])
      } else {
        assert.equal(writeControl.requiredRevisionId, samples[format].revisionId)
        if (format === 'docs')
          assert.deepEqual(requests[0].deleteContentRange.range, { startIndex: 1, endIndex: 4 })
        else assert.equal(requests[0].deleteText.objectId, 'label_1')
        assert.equal(requests[1].insertText.text, w.body)
      }
      return json(samples[format])
    })
    assert.equal(result, 'saved')
    assert.equal(writes, 1)
    assert.equal(await send(w, async () => json({ ...meta(format), shared: false })), 'stale')
    await assert.rejects(
      send(w, async () => json({ ...meta(format), version: '45' })),
      /stale/,
    )
    assert.equal(validWork(w, 'drive', 'other', now), false)
    assert.equal(validWork(w, 'drive', 'device', now + 300001), false)
  })
  test(format + ' grants a single named viewer without touching content', async () => {
    const w = await ready(format, propose(share).google)
    assert.equal(w.preview, undefined)
    let writes = 0
    assert.equal(
      await send(w, async (url, opts) => {
        if (!url.includes('/permissions')) return json(meta(format))
        if (!opts.method) return json({ permissions: [] })
        writes++
        assert.deepEqual(JSON.parse(opts.body), {
          type: 'user',
          role: 'reader',
          emailAddress: 'amy@example.org',
        })
        return json({ id: 'perm' })
      }),
      'saved',
    )
    assert.equal(writes, 1)
  })
}
test('Spoken row and slide breaks produce the same editable structure as typing', () => {
  for (const [format, q] of [
    ['sheets', 'Create a Google Sheet called Lab with rows Title comma Score next row Math comma 14'],
    [
      'slides',
      'Create Google Slides called Lab with slides Opening new line Hello next slide Questions new line Thanks',
    ],
  ]) {
    const call = voiceProposal(q, profile, now)?.external
    assert.equal(call.google.body, propose(commands[format][0]).google.body)
  }
})
test('Formulas and merged cells are locked and formula-like strings remain text', async () => {
  const w = await ready('sheets', propose(commands.sheets[1]).google)
  for (const label of ['A1', 'C3', 'D3']) {
    assert.equal(validNative({ ...w, focus: w.preview.blocks.findIndex((b) => b.label === label) }), false)
  }
  const body = '=1+2'
  assert.equal(
    await send({ ...w, body }, async (_, opts) => {
      if (!opts.method) return json(meta('sheets'))
      assert.deepEqual(JSON.parse(opts.body).requests[0].updateCells.rows[0].values[0].userEnteredValue, {
        stringValue: body,
      })
      return json(samples.sheets)
    }),
    'saved',
  )
  assert.equal(validNative({ ...propose(commands.sheets[0]).google, body: 'x,'.repeat(9) }), false)
})
test('Uncertain creation stops, approvals cannot cross accounts, and an aborted request cannot start', async () => {
  const w = propose(commands.docs[0]).google
  let calls = 0
  const request = async () => {
    calls++
    return calls === 1 ? json(samples.docs) : new Response(null, { status: 503 })
  }
  assert.equal(await send(w, request), 'unknown')
  assert.equal(await send(w, request, async () => null), 'unknown')
  await assert.rejects(
    writeGoogle('drive', w, account, { ...creds(request), signal: AbortSignal.abort() }, async () => account),
    /review/,
  )
  assert.equal(calls, 2)
})
test('New blocks append without replacing any existing slides or paragraphs', async () => {
  for (const format of ['docs', 'slides']) {
    const w = await ready(format, propose('Append ' + formats[format].name + ' Lab with text Another').google)
    assert.equal(selectedPart(w).add, true)
    assert.equal(
      await send(w, async (_, opts) => {
        if (!opts.method) return json(meta(format))
        assert.doesNotMatch(opts.body, /delete/)
        assert.match(opts.body, /Another/)
        return json(samples[format])
      }),
      'saved',
    )
  }
})
test('Bounded previews and no interception of unrelated Gmail and Tasks requests', () => {
  const long = { ...samples.docs, body: { content: Array(240).fill(samples.docs.body.content[0]) } }
  const result = decodeWorkspace('docs', 'abc', long, false)
  assert.equal(result.limited, true)
  assert.equal(result.blocks.filter((b) => !b.add).length, 200)
  assert.equal(propose('Draft an email about my slides').app, 'gmail')
  assert.equal(propose('Create a Google task called Read my docs').app, 'tasks')
})

test('new decks remove only the untouched starter slide under revision control', async () => {
  const work = propose(commands.slides[0]).google
  for (const [slide, rev, remove] of [
    [{ objectId: 'p', pageElements: [{ shape: { placeholder: {} } }] }, 'first', true],
    [{ objectId: 'p', pageElements: [] }, undefined, false],
    [{ objectId: 'p', ...samples.slides.slides[0] }, 'first', false],
  ]) {
    let batch
    await send(work, async (url, opts) => {
      if (url.endsWith('batchUpdate')) batch = JSON.parse(opts.body)
      return json({ presentationId: 'abc', revisionId: rev, slides: [slide] })
    })
    assert.equal(
      batch.requests.some((r) => r.deleteObject?.objectId === 'p'),
      remove,
    )
    if (remove) assert.equal(batch.writeControl.requiredRevisionId, rev)
  }
})
test('sharing a new presentation requires the approved contents in the right order', async () => {
  const w = propose(commands.slides[0]).google
  const expected = [
    ['Opening', 'Hello'],
    ['Questions', 'Thanks'],
  ].map((row, i) => ({
    pageElements: row.map((content, j) => ({
      objectId: 'nb_new_' + i + '_' + j,
      shape: { text: { textElements: [{ textRun: { content: content + '\n' } }] } },
    })),
  }))
  const verify = (slides) =>
    checkGoogle(
      w,
      'abc',
      creds(async (url, opts) => {
        assert.equal(opts.method, 'GET')
        if (url.startsWith(formats.slides.url)) return json({ presentationId: 'abc', slides })
        return json({ id: 'abc', name: w.title, mimeType: formats.slides.mime, trashed: false })
      }),
    )
  assert.equal(await verify(expected), true)
  assert.equal(await verify([{}, ...expected]), false)
  assert.equal(await verify(expected.slice(1)), false)
  assert.equal(await verify([...expected].reverse()), false)
  expected[0].pageElements[0].shape.text.textElements[0].textRun.content = 'changed'
  assert.equal(await verify(expected), false)
})
