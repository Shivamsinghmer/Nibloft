import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { cleanSearch, collectSignups, saveHistory, review } from './seo-history.mjs'
import { setup, pageInfo, id } from '../public/measurement.js'
const property = 'https://nibloft.shivammer.me/'
const input = {
  property,
  status: 'ok',
  start: '2026-02-04',
  end: '2026-02-10',
  clicks: 1,
  impressions: 100,
  pages: [{ path: '/college-day-planner', clicks: 1, impressions: 100, position: 6 }],
  keywords: [
    { query: 'college day planner', clicks: 1, impressions: 85, position: 6 },
    { query: 'someone@example.org' },
  ],
}

test('keyword history uses exact seven-day reports and excludes identifying text and unrelated hosts', () => {
  const result = cleanSearch(input)
  assert.equal(result.keywords.length, 1)
  assert.equal(result.ctr, 1)
  assert.throws(() => cleanSearch({ ...input, start: '2026-01-01' }))
  assert.throws(() => cleanSearch({ ...input, property: 'https://example.org' }))
  assert.throws(() => cleanSearch({ ...input, pages: [{ path: 'https://example.org' }] }))
  assert.deepEqual(review({ search: { status: 'processing' } }).suggestions, [])
  assert.equal(review({ search: result }).suggestions.length, 1)
  assert.equal(review({ search: result }, result).previousSearch, null)
})

test('weekly comparisons ignore overlapping snapshots and failed retries preserve successful data', () => {
  const folder = mkdtempSync(join(tmpdir(), 'nibloft-report-'))
  const search = cleanSearch(input)
  const previous = cleanSearch({ ...input, start: '2026-01-28', end: '2026-02-03' })
  saveHistory(folder, { date: '2026-02-06', search: previous })
  saveHistory(folder, { date: '2026-02-12', search })
  const report = saveHistory(folder, { date: '2026-02-13', search })
  assert.equal(report.previousSearch.end, previous.end)
  assert.equal(
    saveHistory(folder, { date: '2026-02-13', search: { status: 'unavailable' } }).search.status,
    'ok',
  )
})

test('signups page through two full weeks without fetching addresses or saving raw attribution', async () => {
  const rows = ['2026-01-29', '2026-02-11'].map((created_at) => ({
    created_at,
    signup_form: 'hero',
    referral_source: 'unknown_123',
  }))
  const days = await collectSignups(
    { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SECRET_KEY: 'stub' },
    '2026-02-12',
    async (url) => {
      const i = Number(url.searchParams.get('offset'))
      assert.equal(url.searchParams.get('select'), 'referral_source,signup_form,created_at')
      return Response.json([rows[i]], { headers: { 'content-range': i + '-' + i + '/2' } })
    },
  )
  assert.equal(days.length, 14)
  assert.equal(days[13].sources.other, 1)
  assert.equal(JSON.stringify(days).includes('unknown_123'), false)
  assert.equal(review({ signups: days, search: { status: 'processing' } }).waitlistUTC.prior.count, 1)
})

test('analytics excludes query strings, full referrer paths and local or preview hosts', () => {
  assert.deepEqual(pageInfo(property + '?email=private#hash', 'https://www.google.com/search?q=x'), {
    page_location: property,
    page_referrer: 'https://www.google.com/',
  })
  assert.equal(pageInfo('https://localhost/', property), null)
})

test('no tag before consent, one page view, one accepted form event, and revocation stops measurement', () => {
  let saved = null,
    script,
    reloaded = false
  const win = new EventTarget()
  Object.assign(win, {
    navigator: {},
    localStorage: {
      getItem: () => saved,
      setItem: (_, v) => {
        saved = v
      },
    },
    location: {
      origin: property.slice(0, -1),
      reload: () => {
        reloaded = true
      },
    },
  })
  const buttons = [{}, {}]
  const doc = Object.assign(new EventTarget(), {
    querySelector: () => ({ href: property }),
    createElement: () => ({ setAttribute() {}, querySelectorAll: () => buttons }),
    body: { append() {} },
    head: {
      append(el) {
        script = el
      },
    },
  })
  setup(win, doc)
  assert.equal(script, undefined)
  buttons[0].onclick()
  assert.equal(win.dataLayer, undefined)
  buttons[1].onclick()
  assert.ok(script.src.endsWith(id))
  win.dispatchEvent(new Event('nibloft:waitlist-accepted'))
  win.dispatchEvent(new Event('nibloft:waitlist-accepted'))
  assert.deepEqual(
    win.dataLayer.filter((a) => a[0] === 'event').map((a) => a[1]),
    ['page_view', 'generate_lead'],
  )
  buttons[0].onclick()
  assert.equal(win['ga-disable-' + id], true)
  assert.equal(reloaded, true)
})
