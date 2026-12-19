const { test } = require('node:test')
const assert = require('node:assert/strict')
const { cleanPhoto, photoReply } = require('../photo.cjs')
const { readFileSync } = require('node:fs')
const jpeg = readFileSync(require('node:path').resolve(__dirname, '../../assets/room-reef.jpg'))
test('photo input strips JPEG metadata and rejects URLs and oversized frames', () => {
  const cleaned = cleanPhoto(jpeg.toString('base64'))
  assert.ok(cleaned)
  assert.equal(cleanPhoto(cleaned), cleaned)
  for (const invalid of [
    null,
    'https://example.com/',
    jpeg.toString('base64').slice(0, -12),
    'a'.repeat(700001),
    {},
    [],
  ])
    assert.equal(cleanPhoto(invalid), false)
  const frame = Buffer.from(jpeg)
  frame.writeUInt16BE(65535, frame.indexOf(Buffer.from([255, 192])) + 5)
  assert.equal(cleanPhoto(frame.toString('base64')), false)
  const exif = Buffer.from(jpeg)
  exif[3] = 225
  assert.equal(cleanPhoto(exif.toString('base64')), cleaned)
  const icc = Buffer.concat([
    jpeg.subarray(0, 2),
    Buffer.from([255, 226, 0, 6, 1, 2, 3, 4]),
    jpeg.subarray(2),
  ])
  assert.equal(cleanPhoto(icc.toString('base64')), cleaned)
})
test('photo replies are text only, isolated from chat history and reject incomplete output', async () => {
  const reply = await photoReply(
    'test',
    async (url, init) => {
      const request = JSON.parse(init.body)
      assert.equal(request.messages.length, 2)
      assert.equal(request.tools, undefined)
      assert.match(request.messages[0].content, /untrusted/)
      return Response.json({ choices: [{ finish_reason: 'length', message: { content: 'Partial' } }] })
    },
    'Be helpful',
    'Explain',
    'abc',
    new AbortController().signal,
  )
  assert.equal(reply, undefined)
})
