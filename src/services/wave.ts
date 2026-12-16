// Both voice adapters stream mono, signed little-endian 16-bit PCM.
// Native audio players need the sample rate in a container header.
export function toWave(pcm: ArrayBuffer, rate: number) {
  if (
    (rate !== 24000 && rate !== 16000) ||
    pcm.byteLength < 2 ||
    pcm.byteLength % 2 ||
    pcm.byteLength > 8_000_000
  )
    throw new Error('Invalid audio')
  const wave = new Uint8Array(44 + pcm.byteLength)
  const header = new DataView(wave.buffer)
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) wave[at + i] = s.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  header.setUint32(4, wave.length - 8, true)
  ascii(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, rate, true)
  header.setUint32(28, rate * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  ascii(36, 'data')
  header.setUint32(40, pcm.byteLength, true)
  wave.set(new Uint8Array(pcm), 44)
  return wave
}
