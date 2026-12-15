'use strict'
const { execFile } = require('node:child_process')
const { world } = require('./international.cjs')

// Only used when Android cannot render the selected voice. Text stays on this
// host. Never allow a shell, a user-supplied voice name or markup in the input.
const codes = new Map([
  ['pt-BR', 'pt-br'],
  ['zh-CN', 'cmn'],
])
const styles = [
  { variant: 'f3', rate: 177, pitch: 58 },
  { variant: 'm3', rate: 152, pitch: 43 },
  { variant: 'f2', rate: 139, pitch: 50 },
]
function render(text, voice, style, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'espeak-ng',
      [
        '--stdin',
        '--stdout',
        '-b',
        '1',
        '-v',
        voice + '+' + style.variant,
        '-s',
        String(style.rate),
        '-p',
        String(style.pitch),
      ],
      { timeout: 6500, signal, encoding: 'buffer', maxBuffer: 6500000, windowsHide: true },
      (err, audio) => (err ? reject(err) : resolve(audio)),
    )
    child.stdin.on('error', reject)
    child.stdin.end(text.replace(/[\[\]<>\u0000-\u001f]/g, ' '))
  })
}

// --stdout emits a fixed mono WAV header with an unknown final length.
function pcm24(wave) {
  if (
    wave.length < 48 ||
    wave.length % 2 ||
    wave.toString('ascii', 0, 4) !== 'RIFF' ||
    wave.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    wave.readUInt32LE(16) !== 16 ||
    wave.readUInt16LE(20) !== 1 ||
    wave.readUInt16LE(22) !== 1 ||
    wave.readUInt32LE(24) !== 22050 ||
    wave.readUInt16LE(34) !== 16 ||
    wave.toString('ascii', 36, 40) !== 'data'
  )
    throw Error('invalid speech')
  const n = (wave.length - 44) / 2
  const output = Buffer.alloc(2 * Math.floor((n * 24000) / 22050))
  for (let i = 0; i < output.length / 2; i++) {
    const position = (i * 22050) / 24000
    const j = Math.floor(position)
    const a = wave.readInt16LE(44 + 2 * j)
    const b = wave.readInt16LE(44 + 2 * Math.min(n - 1, j + 1))
    output.writeInt16LE(Math.round(a + (b - a) * (position - j)), 2 * i)
  }
  return output
}

async function systemSpeech({ language, level, who, text }, res, end, signal) {
  if (
    !world(language) ||
    ![5, 6, 7].includes(level) ||
    ![0, 1, 2].includes(who) ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 3000
  )
    return end(400, {})
  // Filipino uses the phone's native voice. Do not substitute another language.
  if (language === 'fil-PH') return end(503, {})
  const voice = codes.get(language) || language.split('-')[0]
  try {
    const audio = pcm24(await render(text, voice, styles[who], signal))
    if (res.destroyed || signal.aborted) return
    res.writeHead(200, {
      'Content-Type': 'audio/pcm',
      'X-Audio-Rate': '24000',
      'Content-Length': audio.length,
    })
    res.end(audio)
  } catch {
    end(502, {})
  }
}
module.exports = { systemSpeech, pcm24 }
