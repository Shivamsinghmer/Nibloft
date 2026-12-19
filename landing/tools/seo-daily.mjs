import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { parseEnv } from 'node:util'
import { cleanSearch, collectSignups, saveHistory, todayIST } from './seo-history.mjs'

const file = new URL('../.env', import.meta.url)
const env = { ...(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}), ...process.env }
const folder = join(
  process.env.LOCALAPPDATA || join(homedir(), '.local', 'share'),
  'Nibloft',
  'search-history',
)
const date = todayIST()
let search = { status: 'unavailable' },
  signups = null
const failures = []
try {
  if (process.argv.includes('--processing')) search = { status: 'processing' }
  else if (process.argv.includes('--stdin'))
    search = cleanSearch(JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '')))
  else failures.push('Search Console not supplied')
} catch {
  failures.push('Search Console data incomplete or invalid')
}
try {
  signups = await collectSignups(env, date)
} catch {
  failures.push('Waitlist lookup failed')
}
const result = saveHistory(folder, { date, search, signups })
console.log(JSON.stringify({ failures, ...result }, null, 2))
if (failures.length) process.exitCode = 1
