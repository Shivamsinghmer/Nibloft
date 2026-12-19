import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyzeVoice } from '../../src/services/articulation.ts'
import { duration, pose } from '../src/mascots/moves.js'
test('every pose stays finite through a complete animation', () => {
  for (let i = 0; i < 5; i++)
    for (const [name, t] of Object.entries(duration)) {
      for (let frame = 0; frame < 90; frame++) {
        const p = pose(i, name, (t * frame) / 89, -0.5, 0.25)
        assert.ok(
          [p.yaw, p.pitch, p.roll, p.wave, p.lift, p.beat, p.touch, p.gazeX, p.gazeY].every(Number.isFinite),
        )
        assert.ok(p.beat >= 0 && p.beat <= 1)
        if (p.mouth) assert.ok(p.mouth.open >= 0 && p.mouth.open <= 1)
      }
    }
})
test('Dash completes one roll while Lumi sways and blows bubbles', () => {
  const at = (who, t) => pose(who, 'special', duration.special * t)
  assert.ok(Math.abs(at(4, 1).roll + 2 * Math.PI) < 1e-5)
  assert.ok(at(4, 0.5).lift > 0.4)
  assert.ok(at(3, 0.5).mouth.open > 0.4)
  assert.ok(Math.abs(at(3, 0.5).roll) < 0.4)
  assert.ok(Math.abs(at(3, 1).roll) < 1e-5)
})

test('Lumi and Dash both have a visible profile, a voice and a move on first load', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const profiles = html.match(/<article\b[^>]*class="duo-profile"[^>]*>[\s\S]*?<\/article>/g) ?? []
  assert.equal(profiles.length, 2)
  for (const name of ['Lumi', 'Dash']) {
    const profile = profiles.find((entry) => entry.includes(`id="meet-${name.toLowerCase()}"`))
    assert.ok(profile, name)
    assert.doesNotMatch(profile, /<(?:article|nibloft-mascot)\b[^>]*\shidden\b/)
    assert.ok(profile.includes(`character="${name}"`))
    assert.ok(profile.includes(`Hear ${name}`))
    assert.match(profile, /<button\b[^>]*data-move="special"/)
  }
})

test('All five voice previews include the matching caption and lip sync for each recording', () => {
  const samples = JSON.parse(readFileSync(new URL('../src/duo-voice.json', import.meta.url), 'utf8'))
  for (const id of ['zippy', 'folio', 'inky', 'lumi', 'dash']) {
    const wav = readFileSync(new URL('../public/' + id + '-hello.wav', import.meta.url))
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.readUInt16LE(20), 1, 'PCM audio')
    assert.equal(wav.readUInt16LE(22), 1, 'mono audio')
    assert.equal(wav.readUInt16LE(34), 16)
    const data = wav.indexOf('data')
    assert.ok(data > 0)
    const pcm = new Int16Array(wav.buffer, wav.byteOffset + data + 8, wav.readUInt32LE(data + 4) / 2)
    const cues = analyzeVoice(pcm, wav.readUInt32LE(24))
    assert.ok(
      cues.some((value) => value > 16),
      id + ' should speak',
    )
    assert.equal(Buffer.from(cues).toString('base64'), samples[id].cues)
    assert.ok(samples[id].text.toLowerCase().includes(id))
  }
})
