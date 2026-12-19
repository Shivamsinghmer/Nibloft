import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { motions } from '../src/mascotAnimations.android.ts'
import { readFileSync } from 'node:fs'
import { nearLatest, placement, tabs, transition } from '../src/services/motion.ts'
import { moods } from '../src/model.ts'

test('Android has a distinct Hugeicons glyph for each outline, mood and tab weight', () => {
  const data = (name) =>
    JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
  const codes = data('icon-codes')
  const keys = Object.keys(data('hugeicons')).map((name) => name + '_190')
  for (const mood of moods) {
    keys.push(mood.toLowerCase() + '_155', mood.toLowerCase() + '_170')
  }
  for (const tab of ['home', 'chat', 'plan', 'game', 'book']) keys.push(tab + '_180', tab + '_235')
  assert.deepEqual(Object.keys(codes).sort(), keys.sort())
  assert.equal(new Set(Object.values(codes)).size, keys.length)
  assert.ok(Object.values(codes).every((n) => n >= 0xe000 && n <= 0xf8ff))
  const font = readFileSync(new URL('../assets/NibloftIcons.ttf', import.meta.url))
  const tables = new Map()
  for (let i = 12; i < 12 + font.readUInt16BE(4) * 16; i += 16) {
    tables.set(font.toString('ascii', i, i + 4), font.readUInt32BE(i + 8))
  }
  // TrueType maxp.numGlyphs includes the required missing-glyph sentinel.
  assert.equal(font.readUInt16BE(tables.get('maxp') + 4), keys.length + 1)
})

test('Android native Lottie names match the fallback asset for every mascot and motion', () => {
  const list = readFileSync(new URL('../src/mascotAnimations.ts', import.meta.url), 'utf8')
  const paths = [...list.matchAll(/assets\/lottie\/([\w-]+\.json)/g)].map((m) => 'mascots/' + m[1])
  assert.equal(new Set(paths).size, 15)
  assert.deepEqual(motions, paths)
  for (const file of paths) {
    const animation = JSON.parse(
      readFileSync(new URL('../assets/' + file.replace('mascots/', 'lottie/'), import.meta.url), 'utf8'),
    )
    assert.ok(animation.layers.length > 0)
  }
})

test('every tab moves toward its dock position, mirrored in RTL', () => {
  for (const [i, from] of tabs.entries())
    for (const [j, to] of tabs.entries()) {
      const dx = placement(transition(from, to, false)).x
      const reverse = placement(transition(from, to, true)).x
      assert.equal(Math.sign(dx), Math.sign(j - i))
      assert.equal(dx + reverse, 0)
    }
})

test('starting and returning from immersive screens have opposite depth cues', () => {
  for (const [parent, route] of [
    ['play', 'game'],
    ['play', 'pairs'],
    ['chat', 'call'],
  ]) {
    assert.ok(placement(transition(parent, route, false)).scale < 1)
    assert.ok(placement(transition(route, parent, false)).scale > 1)
  }
})

test('initial display, unchanged routes and still mode stay at rest', () => {
  const neutral = { x: 0, y: 0, alpha: 1, scale: 1 }
  for (const page of [...tabs, 'call', 'pairs', 'intro', 'setup']) {
    assert.deepEqual(placement(transition('', page, false)), neutral)
    assert.deepEqual(placement(transition(page, page, true)), neutral)
  }
  assert.deepEqual(placement('still'), neutral)
})

test('follow latest only within a short scroll of the end, including overscroll and short threads', () => {
  assert.equal(nearLatest(280, 640, -14), true)
  assert.equal(nearLatest(1200, 640, 590), true)
  assert.equal(nearLatest(1200, 640, 508), true)
  assert.equal(nearLatest(1200, 640, 507), false)
  assert.equal(nearLatest(1200, 640, 0), false)
})

test('jump to latest has a label for every selectable language', () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
  const copy = read('latest-copy')
  assert.equal(copy.length, lastLanguageSlot)
  assert.ok(copy.every((s) => s.trim()))
})
