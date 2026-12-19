import { campus, pages } from './campus.mjs'
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const sourceByPath = new Map([
  ...pages.map((p) => ['/' + p.slug, p.slug]),
  ...campus.map((p) => ['/watch/' + p.id, 'film-' + p.id]),
])
const tags = new Set([
  ...sourceByPath.values(),
  'google-search',
  'bing',
  'chatgpt',
  'perplexity',
  'linkedin',
  'x',
  'producthunt',
  'google',
])
export const day = (iso, offset = 0) =>
  new Date(Date.parse(iso + 'T00:00Z') + offset * 86400000).toISOString().slice(0, 10)
export const todayIST = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
const property = 'https://nibloft.shivammer.me/'
const integer = (n) => Number.isSafeInteger(n) && n >= 0
function metrics(r) {
  if (!integer(r.clicks) || !integer(r.impressions) || r.clicks > r.impressions)
    throw Error('Use exact clicks and impressions from Search Console')
  const position = Number.isFinite(r.position) && r.position > 0 ? r.position : null
  return {
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.impressions ? +((100 * r.clicks) / r.impressions).toFixed(2) : null,
    position,
  }
}
export function cleanSearch(input) {
  if (['processing', 'unavailable'].includes(input?.status)) return { status: input.status }
  if (
    input?.property !== property ||
    input.status !== 'ok' ||
    !/^\d{4}-\d\d-\d\d$/.test(input.end) ||
    day(input.end, -6) !== input.start ||
    input.end > todayIST()
  )
    throw Error('Expected seven days from the verified Nibloft property')
  const pages = [],
    keywords = []
  for (const row of input.pages) {
    const url = new URL(row.path, property)
    if (url.origin + '/' !== property) throw Error('Incorrect property')
    if (url.pathname === '/' || sourceByPath.has(url.pathname))
      pages.push({ path: url.pathname, ...metrics(row) })
  }
  for (const row of input.keywords) {
    const keyword = String(row.query ?? '')
      .trim()
      .toLowerCase()
    if (!keyword || keyword.length > 120 || /[@<>\x00-\x1f]|\d{7,}|https?:/i.test(keyword)) continue
    keywords.push({ query: keyword, ...metrics(row) })
  }
  return { status: 'ok', start: input.start, end: input.end, ...metrics(input), pages, keywords }
}

export async function collectSignups(env, date, request = fetch) {
  const url = new URL('/rest/v1/waitlist', env.SUPABASE_URL)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co') || !env.SUPABASE_SECRET_KEY)
    throw Error('No waitlist credentials')
  const from = day(date, -14)
  url.searchParams.set('select', 'referral_source,signup_form,created_at')
  url.searchParams.set('order', 'position.asc')
  url.searchParams.append('created_at', 'gte.' + from + 'T00:00:00Z')
  url.searchParams.append('created_at', 'lt.' + date + 'T00:00:00Z')
  const days = Array.from({ length: 14 }, (_, i) => ({
    date: day(from, i),
    count: 0,
    sources: {},
    forms: {},
  }))
  let offset = 0
  for (;;) {
    url.searchParams.set('offset', offset)
    const res = await request(url, {
      headers: { apikey: env.SUPABASE_SECRET_KEY, Prefer: 'count=exact' },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) throw Error('Waitlist request failed')
    const total = Number(res.headers.get('content-range')?.split('/')[1])
    if (!integer(total)) throw Error('Waitlist count unavailable')
    const rows = await res.json()
    for (const row of rows) {
      const d = days.find((d) => d.date === new Date(row.created_at).toISOString().slice(0, 10))
      if (!d) throw Error('Unexpected signup date')
      const tag = row.referral_source
      const label = !tag ? 'unattributed' : tags.has(tag) ? tag : 'other'
      const form = ['hero', 'loft', 'direct'].includes(row.signup_form) ? row.signup_form : 'other'
      d.count++
      d.sources[label] = (d.sources[label] || 0) + 1
      d.forms[form] = (d.forms[form] || 0) + 1
    }
    offset += rows.length
    if (offset >= total) break
    if (!rows.length) throw Error('Incomplete waitlist results')
  }
  return days
}

function sum(days) {
  const sources = {}
  let count = 0
  for (const d of days) {
    count += d.count
    for (const [k, v] of Object.entries(d.sources)) sources[k] = (sources[k] || 0) + v
  }
  return { from: days[0].date, to: days.at(-1).date, count, sources }
}

export function review(snapshot, previous) {
  const { search, signups } = snapshot
  const current = signups ? sum(signups.slice(7)) : null
  const prior = signups ? sum(signups.slice(0, 7)) : null
  const compare =
    search.status === 'ok' && previous?.status === 'ok' && previous.end === day(search.start, -1)
      ? previous
      : null
  const result = {
    date: snapshot.date,
    waitlistUTC: { yesterday: signups?.at(-1) ?? null, current, prior },
    search,
    previousSearch: compare,
    suggestions: [],
  }
  if (search.status !== 'ok' || !search.impressions) return result
  for (const row of search.pages) {
    const before = compare?.pages.find((p) => p.path === row.path)
    const label = sourceByPath.get(row.path)
    const attributed = current && label ? current.sources[label] || 0 : null
    let action
    if (before?.clicks >= 5 && row.clicks <= before.clicks * 0.7)
      action = 'Review lost queries and check indexing before revising the opening answer.'
    else if (row.impressions >= 20 && row.position !== null && row.position <= 10 && row.ctr < 2)
      action = 'Compare the title and description with the actual query intent. Test one clearer title.'
    else if (row.impressions >= 20 && row.position > 10 && row.position <= 20)
      action = 'Check the page-specific queries and add one relevant worked example and an internal link.'
    else if (row.clicks >= 10 && attributed === 0)
      action = 'Test the mobile waitlist link and referral label. Verify the path before changing copy.'
    if (action)
      result.suggestions.push({ ...row, previousClicks: before?.clicks ?? null, attributed, action })
  }
  result.suggestions.sort((a, b) => b.impressions - a.impressions)
  result.suggestions = result.suggestions.slice(0, 3)
  return result
}

export function saveHistory(folder, snapshot) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const file = (date) => join(folder, date + '.json')
  const read = (date) => (existsSync(file(date)) ? JSON.parse(readFileSync(file(date), 'utf8')) : null)
  const old = read(snapshot.date)
  if (old?.search?.status === 'ok' && snapshot.search.status !== 'ok') snapshot.search = old.search
  if (!snapshot.signups && old?.signups) snapshot.signups = old.signups
  const dest = file(snapshot.date)
  writeFileSync(dest + '.tmp', JSON.stringify(snapshot, null, 2), { mode: 0o600 })
  renameSync(dest + '.tmp', dest)
  let previous
  if (snapshot.search.status === 'ok') {
    for (let i = 1; i <= 14; i++) {
      const prior = read(day(snapshot.date, -i))?.search
      if (prior?.status === 'ok' && prior.end === day(snapshot.search.start, -1)) {
        previous = prior
        break
      }
    }
  }
  return review(snapshot, previous)
}
