import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { shows, reactionDelay, reactionPose, showDuration } from '../../src/three/homeReactions.ts'
import { analyzeVoice } from '../../src/services/articulation.ts'
import { unpackModel } from '../../src/three/stage.ts'

const load = (path) => readFileSync(new URL(path, import.meta.url))
test('each tap scene has all its props and both timed voice recordings', () => {
  const names = ['Zippy', 'Folio', 'Inky', 'Lumi', 'Dash']
  const ids = new Set()
  for (const [i, group] of shows.entries()) {
    const kit = unpackModel(new Uint8Array(load('../../assets/models/' + names[i] + 'Props.glb')))
    for (const [move] of group) {
      ids.add(move)
      for (const lang of ['en', 'hi']) {
        const bytes = new Uint8Array(load('../../assets/voice/home/' + move + '-' + lang + '.wav'))
        const view = new DataView(bytes.buffer)
        assert.equal(view.getUint32(24, true), 24000)
        assert.equal(view.getUint32(40, true), bytes.length - 44)
        const cues = analyzeVoice(new Int16Array(bytes.buffer, 44), 24000)
        const ms = cues.length * 25
        assert.ok(cues.some((x) => x > 32))
        assert.ok(reactionDelay(move, ms) + ms < showDuration)
      }
      for (let t = 150; t < showDuration; t += 100) {
        const pose = reactionPose(i, { move, side: 1, zone: 0 }, t)
        for (const prop of pose.props) assert.ok(kit.some((k) => k.name === prop.name))
      }
    }
  }
  assert.equal(ids.size, 25)
})
test('Campus stories have separate covers, fast-start movies and English captions', () => {
  const html = load('../index.html').toString()
  assert.doesNotMatch(html, /<video[^>]*src=|<source[^>]*\.mp4/)
  for (const key of ['internals', 'placements', 'college-day']) {
    assert.ok(html.includes('data-film="' + key + '"'))
    const path = '../public/campus/' + key
    assert.equal(load(path + '.jpg').readUInt16BE(), 0xffd8)
    const movie = load(path + '.mp4')
    assert.equal(movie.toString('ascii', 4, 8), 'ftyp')
    assert.ok(movie.indexOf('moov') > 0 && movie.indexOf('moov') < movie.indexOf('mdat'))
    const track = load(path + '.vtt').toString()
    assert.ok(track.startsWith('WEBVTT'))
    assert.equal(track.match(/\d\d:\d\d:\d\d\.\d{3} --> /g)?.length, 27)
  }
})
