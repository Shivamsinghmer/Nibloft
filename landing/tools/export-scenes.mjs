// Rebuild the self-contained, transparent Lottie animations for other Nibloft clients.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { illustrate } from '../src/scene-art.js'

const out = resolve(process.argv[2] || '.data/animations')
const sources = {
  hearts: 'inky-tap',
  pages: 'folio-tap',
  quiz: 'zippy-hint',
  sprint: 'zippy-focus',
  delivery: 'zippy-ride',
  story: 'folio-focus',
  mystery: 'folio-hint',
  music: 'inky-focus',
  idea: 'inky-hint',
  approved: 'inky-win',
  trophy: 'zippy-win',
  graduate: 'folio-win',
}
await mkdir(out, { recursive: true })
for (const [scene, source] of Object.entries(sources)) {
  const folder = scene === 'delivery' ? '../assets/' : '../../assets/lottie/'
  const file = new URL(folder + source + '.json', import.meta.url)
  const data = illustrate(scene, JSON.parse(await readFile(file, 'utf8')))
  const name = source.split('-')[0] + '-' + scene + '.json'
  await writeFile(resolve(out, name), JSON.stringify(data))
  console.log(name, data.op / data.fr + 's', data.layers.length + ' layers')
}
