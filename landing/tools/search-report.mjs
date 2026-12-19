import { readFileSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { pages, campus } from './campus.mjs'

// Local operator command. Never send a subscriber address to a search service.
const property = 'https://nibloft.shivammer.me/'
const labels = new Set([
  ...pages.map((p) => p.slug),
  ...campus.map((p) => 'film-' + p.id),
  'google',
  'google-search',
  'bing',
  'chatgpt',
  'chatgpt-com',
  'chatgpt.com',
  'perplexity',
  'linkedin',
  'x',
  'producthunt',
])
const file = new URL('../.env', import.meta.url)
const env = { ...(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}), ...process.env }
const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10)
const startDate = day(30),
  endDate = day(3)
async function signups() {
  const url = new URL('/rest/v1/waitlist', env.SUPABASE_URL)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co'))
    throw Error('Expected a Supabase URL')
  url.searchParams.set('select', 'referral_source,signup_form')
  url.searchParams.set('order', 'position.asc')
  url.searchParams.append('created_at', 'gte.' + startDate + 'T00:00:00Z')
  url.searchParams.append('created_at', 'lt.' + day(2) + 'T00:00:00Z')
  let count = 0
  const totals = new Map()
  for (;;) {
    url.searchParams.set('offset', count)
    const res = await fetch(url, {
      headers: { apikey: env.SUPABASE_SECRET_KEY, Prefer: 'count=exact' },
      redirect: 'error',
    })
    if (!res.ok) throw Error('Waitlist count HTTP ' + res.status)
    const rows = await res.json()
    for (const row of rows) {
      const tag = row.referral_source
      const key = (tag ? (labels.has(tag) ? tag : 'other') : 'unattributed') + ' / ' + row.signup_form
      totals.set(key, (totals.get(key) || 0) + 1)
    }
    count += rows.length
    if (!rows.length || count >= Number(res.headers.get('content-range')?.split('/')[1])) break
  }
  console.log('New waitlist addresses (including any test signups)', count, Object.fromEntries(totals))
}
async function search() {
  const endpoint =
    'https://www.googleapis.com/webmasters/v3/sites/' +
    encodeURIComponent(property) +
    '/searchAnalytics/query'
  const res = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + env.GSC_ACCESS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, dimensions: ['page', 'query'], rowLimit: 2500 }),
  })
  if (!res.ok) throw Error('Search Console HTTP ' + res.status)
  const rows = (await res.json()).rows || []
  console.log('Reported page/query pairs', rows.length, '(limited by Google, not complete traffic)')
  console.table(
    rows
      .filter((r) => r.keys[0].startsWith(property))
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 20)
      .map((r) => ({
        page: new URL(r.keys[0]).pathname,
        query: r.keys[1],
        clicks: r.clicks,
        impressions: r.impressions,
        CTR: (100 * r.ctr).toFixed(1) + '%',
        position: r.position.toFixed(1),
      })),
  )
}
console.log('28 days', startDate, 'through', endDate, '· Search Console uses Pacific dates, signups use UTC.')
if (env.SUPABASE_URL && env.SUPABASE_SECRET_KEY) await signups()
else console.log('Waitlist credentials absent. Skipping signup counts.')
if (env.GSC_ACCESS_TOKEN) await search()
else
  console.log(
    'Use the verified Search Console report in Chrome or supply a temporary GSC_ACCESS_TOKEN for this session.',
  )
