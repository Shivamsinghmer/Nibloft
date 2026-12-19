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
      const expected = [240, 232, 224][who]
      assert.ok(Math.abs(pitch - expected) < 4, 'unexpected character pitch ' + pitch)
      pitches.push(Math.round(pitch))
      assert.ok(characterVoice(who, rate)(new Int16Array(rate)).every((sample) => sample === 0))
    }
    assert.equal(new Set(pitches).size, 3)
  }
  assert.throws(() => characterReply(new ArrayBuffer(3), 24000, 1))
  assert.throws(() => characterVoice(4, 16000))
})

test('isolated consonants leave no delayed echo and full-scale input stays bounded', () => {
  for (const rate of [16000, 24000]) {
    for (const who of [0, 1, 2]) {
      const sound = new Int16Array(rate / 2)
      const end = rate / 4
      for (let i = 0; i < end; i++) sound[i] = i % 3 === 0 ? 30000 : -30000
      const out = characterVoice(who, rate)(sound)
      assert.ok(out.every((s) => Math.abs(s) <= 30000))
      assert.ok(out.subarray(end + rate * 0.03).every((s) => s === 0))
    }
  }
})

test('the last consonant survives the shorter read-aloud tail', () => {
  const raw = new Int16Array(24000)
  raw.fill(4500, raw.length - 240)
  for (const who of [0, 1, 2]) {
    const out = new Int16Array(characterReply(raw.buffer, 24000, who))
    assert.ok(out.slice(raw.length).some((x) => x > 1000))
    assert.ok(out.slice(-48).every((x) => x === 0))
  }
})
