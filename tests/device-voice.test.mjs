import test from 'node:test'
import assert from 'node:assert/strict'
import { devicePCM } from '../src/services/deviceVoice.ts'
import { characterReply } from '../src/services/characterVoice.ts'
import { toWave } from '../src/services/wave.ts'
import { analyzeVoice } from '../src/services/articulation.ts'
import { providerFor } from '../src/services/api.ts'

test('international text uses the paired account by default', () => {
  const previous = process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER
  try {
    delete process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER
    assert.equal(providerFor(true), providerFor(false))
    process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER = 'openai'
    assert.notEqual(providerFor(true), providerFor(false))
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER
    else process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER = previous
  }
})
test('Android speech is resampled before the three distinct character filters and mouth cues', () => {
  for (const rate of [16000, 22050, 24000, 44100, 48000]) {
    const input = Int16Array.from({ length: rate / 5 }, (_, i) => Math.round(9300 * Math.sin(i * 0.091)))
    const wav = toWave(input.buffer, 24000)
    new DataView(wav.buffer).setUint32(24, rate, true)
    const bytes = new Uint8Array(wav.byteLength + 4)
    bytes.set(new Uint8Array(wav), 4)
    const pcm = devicePCM(bytes.subarray(4))
    assert.equal(pcm.byteLength, 9600)
    const voices = [0, 1, 2].map((who) => characterReply(pcm, 24000, who))
    assert.notDeepEqual(voices[0], voices[1])
    assert.notDeepEqual(voices[1], voices[2])
    for (const voice of voices) assert.ok(analyzeVoice(new Int16Array(voice), 24000).some((n) => n > 0))
  }
})
test('truncated and unsupported device speech buffers fail closed', () => {
  const wave = new Uint8Array(toWave(new ArrayBuffer(4800), 24000))
  assert.throws(() => devicePCM(wave.subarray(0, 120)))
  wave[22] = 2
  assert.throws(() => devicePCM(wave))
  wave[22] = 1
  wave.fill(0, 24, 28)
  assert.throws(() => devicePCM(wave))
})
