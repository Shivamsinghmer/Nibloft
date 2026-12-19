import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { render, sitemap } from './guides.mjs'
import { pages, campus } from './campus.mjs'
import { searchMarkup } from './search.mjs'
import { schedule } from '../public/campus-tools.js'
import { referral } from '../src/referral.js'

test('each canonical page has a unique title, a static home link and a sitemap entry', () => {
  const home = searchMarkup(readFileSync('index.html', 'utf8')).html
  const map = readFileSync('public/sitemap.xml', 'utf8').replaceAll('\r\n', '\n')
  assert.equal(map, sitemap())
  assert.equal(map.match(/<loc>/g).length, 8)
  const titles = new Set()
  for (const watch of [false, true])
    for (const p of watch ? campus : pages) {
      const slug = watch ? 'watch/' + p.id : p.slug
      const url = 'https://nibloft.shivammer.me/' + slug
      const html = render(p, watch)
      assert.ok(home.includes('href="/' + slug + '"'))
      assert.ok(map.includes('<loc>' + url + '</loc>'))
      assert.ok(html.includes('rel="canonical" href="' + url + '"'))
      assert.equal(html.match(/<h1>/g).length, 1)
      titles.add(html.match(/<title>(.*?)<\/title>/)[1])
      const graph = JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)[1])['@graph']
      assert.equal(graph[0].url, url)
      if (watch) {
        const video = graph.find((item) => item['@type'] === 'VideoObject')
        assert.ok(html.includes('src="' + new URL(video.contentUrl).pathname + '"'))
        assert.ok(html.includes('poster="' + new URL(video.thumbnailUrl).pathname + '"'))
        assert.equal(html.match(/<strong>\d\d:\d\d<\/strong>/g).length, 27)
        assert.ok(map.includes(video.contentUrl))
      }
    }
  assert.equal(titles.size, 7)
})
test('study plans include all breaks, finish on time and reject impossible workloads', () => {
  const make = (minutes, topics = 'A,B,C') => schedule({ minutes, topics, start: '19:00' })
  assert.deepEqual(
    make(90).map((row) => row[0]),
    ['19:00', '19:27', '19:32', '19:59', '20:04', '20:30'],
  )
  assert.match(make(30), /40 minutes/)
  assert.match(make(60, ',  ,'), /one to six/)
  assert.equal(make(360, 'A').at(-1)[0], '01:00 (next day)')
})
test('the commute planner works backwards across midnight', () => {
  assert.equal(schedule({ start: '09:00', buffer: 15, ready: 30, travel: 45 })[0][0], '07:30')
  assert.equal(schedule({ start: '00:30', buffer: 15, ready: 30, travel: 45 })[0][0], '23:00 (previous day)')
})
test('signup attribution keeps only valid short labels and recognises search and answer referrals', () => {
  assert.equal(referral('?utm_source=study-timetable-maker', ''), 'study-timetable-maker')
  assert.equal(referral('?utm_source=chatgpt.com', ''), 'chatgpt')
  assert.equal(referral('', 'https://www.google.co.in/search?q=private'), 'google-search')
  assert.equal(referral('', 'https://chatgpt.com/share/private'), 'chatgpt')
  assert.equal(referral('?utm_source=https://example.org', 'https://google.com.example.org'), null)
})
