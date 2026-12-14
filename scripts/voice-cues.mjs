import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { analyzeVoice } from '../src/services/articulation.ts'

const files = Array.from(
  readFileSync('src/assets.ts', 'utf8').matchAll(/require\('\.\.\/(assets\/voice\/[^']+\.mp3)'\)/g),
  (m) => m[1],
)
if (files.length !== 324) throw Error('Unexpected clip count')
const cues = files.map((file) => {
  const audio = execFileSync(
    process.env.FFMPEG || 'ffmpeg',
    ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'],
    { windowsHide: true },
  )
  return Buffer.from(
    analyzeVoice(new Int16Array(audio.buffer, audio.byteOffset, audio.length / 2), 16000),
  ).toString('base64')
})
writeFileSync('src/data/voice-cues.json', JSON.stringify(cues) + '\n')
console.log('Generated mouth cues for', cues.length, 'clips')
