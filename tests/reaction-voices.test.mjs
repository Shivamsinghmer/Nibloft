import { reactionLines } from '../src/data/reactionLines.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyzeVoice, animateVoice, cueMs, voiceFrame } from '../src/services/articulation.ts'
import { reactionDelay, reactionLine, shows, showDuration } from '../src/three/homeReactions.ts'

test('all 50 Home voice clips have matching mouth cues and fit their scene', () => {
  const index = readFileSync('src/data/reactionClips.ts', 'utf8')
  const voices = new Set()
  for (const [move] of shows.flat()) {
    for (const lang of ['en', 'hi']) {
      const path = 'assets/voice/home/' + move + '-' + lang + '.wav'
      const wave = readFileSync(path)
      assert.equal(wave.toString('ascii', 0, 4), 'RIFF')
      assert.equal(wave.readUInt16LE(22), 1)
      assert.equal(wave.readUInt32LE(24), 24000)
      assert.equal(wave.readUInt32LE(40), wave.length - 44)
      const pcm = new Int16Array(wave.buffer, wave.byteOffset + 44, (wave.length - 44) / 2)
      const cues = analyzeVoice(pcm, 24000)
      const encoded = Buffer.from(cues).toString('base64')
      assert.ok(
        cues.some((c) => c >= 96),
        path + ' is silent',
      )
      assert.ok(
        index.includes("require('../../" + path + "'), cues: '" + encoded + "'"),
        path + ' cues changed',
      )
      const duration = cues.length * cueMs
      const start = reactionDelay(move, duration)
      assert.ok(start >= 0 && duration + start < showDuration, path + ' too long')
      voices.add(encoded)
    }
  }
  assert.equal(voices.size, 50)
})

test('each selectable language has an action-specific line for every mascot', () => {
  const locales = JSON.parse(readFileSync('src/data/languages.json', 'utf8'))
  for (let lang = 1; lang < locales.length; lang++) {
    const [code] = locales[lang]
    for (const [avatar, scenes] of shows.entries()) {
      const lines = scenes.map(([move, en, hi]) => {
        const line = reactionLine(avatar, { move }, lang, code)
        assert.ok(line.trim())
        const expected = lang === 1 ? en : lang === 2 ? hi : reactionLines[code.split('-')[0]]?.[move]
        assert.equal(line, expected, code + ' ' + move)
        return line
      })
      assert.equal(new Set(lines).size, 5)
    }
  }
})

test('a reaction drives the correct 3D mouth without interrupting its scene or the next speaker', () => {
  for (let avatar = 0; avatar < 5; avatar++) {
    const release = animateVoice(avatar, () => ({ open: 0.7, wide: 0.5 }), 4, true)
    const frame = voiceFrame(avatar, 123)
    assert.equal(frame.reaction, true)
    assert.equal(frame.open, 0.7)
    assert.equal(voiceFrame((avatar + 1) % 5, 123).open, 0)
    const stop = animateVoice(avatar, () => ({ open: 0.3, wide: 0.4 }), 2)
    release()
    assert.equal(voiceFrame(avatar, 124).reaction, false)
    assert.equal(voiceFrame(avatar, 124).open, 0.3)
    stop()
  }
})
