// Android TTS engines return different sample rates. Normalize mono 16-bit WAV
// to the same PCM format the mascot filters and mouth animation use for chat.
export function devicePCM(bytes: Uint8Array): ArrayBuffer {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (
    bytes.length < 46 ||
    bytes.length > 8000000 ||
    data.getUint32(0) !== 0x52494646 ||
    data.getUint32(8) !== 0x57415645
  )
    throw Error('Invalid WAV')
  let rate = 0
  for (let at = 12; at + 8 <= bytes.length; ) {
    const chunk = data.getUint32(at)
    const size = data.getUint32(at + 4, true)
    at += 8
    if (at + size > bytes.length) break
    if (chunk === 0x666d7420 && size >= 16) {
      if (
        data.getUint16(at, true) !== 1 ||
        data.getUint16(at + 2, true) !== 1 ||
        data.getUint16(at + 14, true) !== 16
      )
        break
      rate = data.getUint32(at + 4, true)
    } else if (chunk === 0x64617461) {
      if (rate < 8000 || rate > 48000 || size < 4 || size % 2) break
      const count = size / 2
      const length = Math.floor((count * 24000) / rate)
      if (length > 3995000) break
      const pcm = new Int16Array(length)
      for (let i = 0; i < length; i++) {
        const position = (i * rate) / 24000
        const j = Math.floor(position)
        const a = data.getInt16(at + 2 * j, true)
        const b = data.getInt16(at + 2 * Math.min(count - 1, j + 1), true)
        pcm[i] = Math.round(a + (b - a) * (position - j))
      }
      return pcm.buffer
    }
    at += size + (size % 2)
  }
  throw Error('Unsupported voice format')
}
