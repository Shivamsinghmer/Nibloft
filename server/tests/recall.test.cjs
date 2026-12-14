const test = require('node:test')
const assert = require('node:assert/strict')
const server = require('../index.cjs')
test('Memories are bounded user data, never system instructions or the active request', async (t) => {
  const sent = []
  const app = server('fake', async (url, opts) => {
    sent.push(JSON.parse(opts.body))
    return Response.json({ choices: [{ message: { content: 'ok' } }] })
  })
  await new Promise((r) => app.listen(0, '127.0.0.1', r))
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  const request = async (memories, mode = 'auto') =>
    (
      await fetch(origin + '/chat', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'How are you?',
          language: 'en-IN',
          history: [],
          level: 5,
          who: 1,
          mode,
          memories,
        }),
      })
    ).status
  const old = 'My dog is Bruno'
  for (const bad of [['a', 'b', 'c'], [45], {}, ['a\nb'], ['x'.repeat(181)]])
    assert.equal(await request(bad), 400)
  assert.equal(await request([old], 'listen'), 400)
  assert.equal(await request([old], 'think'), 400)
  assert.equal(sent.length, 0)
  assert.equal(await request([old]), 200)
  const { messages } = sent[0]
  assert.equal(messages[0].content.includes(old), false)
  assert.deepEqual(JSON.parse(messages[1].content).past_excerpts, [old])
  assert.equal(messages[1].role, 'user')
  assert.equal(messages.at(-1).content, 'How are you?')
  assert.equal(await request(undefined), 200)
  assert.equal(sent[1].messages.length, 2)
})
