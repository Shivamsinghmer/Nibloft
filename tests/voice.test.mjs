import test from 'node:test'
import assert from 'node:assert/strict'
import { characterVoice, characterReply } from '../src/services/characterVoice.ts'
import { spokenText } from '../src/services/spokenText.ts'

test('read normal words naturally while preserving spelling, acronyms and file names', () => {
  assert.equal(spokenText('NEXT STEP: **Step** by S-T-E-P.'), 'next step: **step** by step.')
  for (const example of [
    'It is spelled S-T-E-P.',
    'DNA, USB, AI, PDF',
    'Read STEP.pdf at https://example.org/STEP',
    'चलिए शुरू करें।',
  ]) {
    assert.equal(spokenText(example), example)
  }
})

test('all three voices raise pitch differently without changing frame length or introducing chunk seams', () => {
  for (const rate of [16000, 24000]) {
    const raw = Int16Array.from({ length: rate }, (_, i) =>
      Math.round(9000 * Math.sin((2 * Math.PI * i * 200) / rate)),
    )
    const pitches = []
    for (const who of [0, 1, 2]) {
      const full = characterVoice(who, rate)(raw.slice())
      const split = characterVoice(who, rate)
      const audio = raw.slice()
      for (let i = 0; i < rate; i += 317) split(audio.subarray(i, i + 317))
      assert.deepEqual(audio, full)
      assert.equal(full.length, rate)
      const pitch =
        full.reduce((sum, x, i) => sum + Number(i >= rate / 10 && x > 0 && full[i - 1] <= 0), 0) / 0.9
      const expected = [308, 291, 279][who]
      assert.ok(Math.abs(pitch - expected) < 4, 'unexpected character pitch ' + pitch)
      pitches.push(Math.round(pitch))
      assert.ok(characterVoice(who, rate)(new Int16Array(rate)).every((sample) => sample === 0))
    }
    assert.equal(new Set(pitches).size, 3)
  }
  assert.throws(() => characterReply(new ArrayBuffer(3), 24000, 1))
  assert.throws(() => characterVoice(4, 16000))
})
