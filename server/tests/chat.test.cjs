const server = require('../index.cjs'),
  test = require('node:test'),
  assert = require('node:assert/strict')
test('only send a valid adult chat to the provider', async (t) => {
  let sent = []
  const app = server('fake-key-for-tests', async (url, o) => {
    sent.push(JSON.parse(o.body))
    return Response.json({ choices: [{ message: { content: 'A sample reply' } }] })
  })
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve))
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  const html = await (await fetch(origin + '/health')).text()
  assert(JSON.parse(html).regional && !html.includes('fake-key-for-tests'))
  const post = (level, from = origin, mode = 'listen') =>
    fetch(origin + '/chat', {
      method: 'POST',
      headers: { Origin: from, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Hey',
        level,
        mode,
        who: 2,
        history: ['Hi', 'Hello'],
        tasks: ['private task'],
      }),
    })
  assert.equal((await post(5, origin, 'invented')).status, 400)
  assert.equal((await post(4)).status, 400)
  assert.equal((await post(5, 'https://example.com')).status, 403)
  assert.equal((await (await post(7)).json()).reply, 'A sample reply')
  assert.equal(sent.length, 1)
  assert.match(sent[0].messages[0].content, /No advice/)
  assert.deepEqual(
    sent[0].messages.map((m) => m.role),
    ['system', 'user', 'assistant', 'user'],
  )
  assert(!JSON.stringify(sent).includes('private task'))
})
