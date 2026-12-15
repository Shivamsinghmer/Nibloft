import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { questions } from '../src/content.js'
import { searchMarkup } from './search.mjs'

test('Search and social metadata refer to the live site and public images', () => {
  const { tags } = searchMarkup('')
  const canonical = tags.find(({ attrs }) => attrs?.rel === 'canonical').attrs.href
  assert.equal(canonical, 'https://nibloft.shivammer.me/')
  for (const name of ['sitemap.xml', 'robots.txt']) {
    assert.ok(readFileSync('public/' + name, 'utf8').includes(canonical))
  }
  const images = tags.filter(({ attrs }) => attrs?.property === 'og:image')
  assert.equal(images.length, 2)
  for (const { attrs } of images) {
    assert.ok(attrs.content.startsWith(canonical))
    const bytes = readFileSync('public' + new URL(attrs.content).pathname)
    assert.equal(bytes.readUInt16BE(0), 0xffd8)
  }
})

test('The answers in linked data and static HTML match the interactive FAQ', () => {
  const { html, tags } = searchMarkup(readFileSync('index.html', 'utf8'))
  const graph = JSON.parse(tags.find(({ tag }) => tag === 'script').children)['@graph']
  const faq = graph.find((node) => node['@type'] === 'FAQPage')
  assert.equal(faq.mainEntity.length, questions.length)
  for (const [i, [question, answer]] of questions.entries()) {
    assert.equal(faq.mainEntity[i].name, question)
    assert.equal(faq.mainEntity[i].acceptedAnswer.text, answer)
    assert.ok(html.includes('<summary>' + question + '</summary>'))
    assert.ok(html.includes('<p>' + answer + '</p>'))
  }
})
