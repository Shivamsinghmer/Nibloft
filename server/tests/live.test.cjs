const test = require('node:test')
const assert = require('node:assert/strict')
const { once, EventEmitter } = require('node:events')
const { WebSocket } = require('ws')
const { fromEnvironment } = require('../index.cjs')
test('only paired calls receive their own finalized transcripts on the hosted relay', async (t) => {
  const token = 'q'.repeat(36),
    frames = []
  let upstream
  const server = fromEnvironment(
    { NIBLOFT_HOSTED: '1', NIBLOFT_ACCESS_TOKEN: token, SARVAM_API_KEY: 'mock' },
    fetch,
    (url) => {
      assert.equal(new URL(url).searchParams.get('stream_type'), 'fast')
      upstream = Object.assign(new EventEmitter(), {
        readyState: 1,
        bufferedAmount: 0,
        send: (s) => frames.push(JSON.parse(s)),
        close() {},
      })
      return upstream
    },
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const path = '/live?level=5&lang=en-IN'
  const connect = (p = path, k = token) =>
    new WebSocket('ws://127.0.0.1:' + server.address().port + p, {
      headers: { Authorization: 'Bearer ' + k },
    })
  for (const args of [
    [path, 'bad'],
    [path.replace('5', '4')],
    ['/listen?level=5&lang=en-IN'],
    [path + '&token=secret'],
  ]) {
    await assert.rejects(once(connect(...args), 'open'), /403/)
  }
  assert.equal(upstream, undefined)
  const ws = connect()
  t.after(() => ws.terminate())
  const receive = async () => JSON.parse((await once(ws, 'message'))[0].toString())
  await once(ws, 'open')
  const msg = (event, text) => upstream.emit('message', JSON.stringify({ event, text }))
  msg('session.begin')
  assert.deepEqual(await receive(), { event: 'ready' })
  for (let i = 1; i <= 2; i++) {
    ws.send('start ' + i)
    ws.send(Buffer.alloc(1600))
    ws.send('end')
    while (frames.length < i * 3) await new Promise((r) => setTimeout(r, 3))
    assert.deepEqual(
      frames.slice(-3).map((x) => x.event),
      ['speech_start', 'audio_input', 'speech_end'],
    )
    msg('transcript.partial', 'ignore')
    msg('transcript.final', 'Turn ' + i)
    assert.deepEqual(await receive(), { id: i, event: 'final', text: 'Turn ' + i })
  }
  ws.send('start 2')
  await once(ws, 'close')
})
