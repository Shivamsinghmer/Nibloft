import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import test from 'node:test'
import { homeLayout, homeStop } from '../src/services/homeLayout.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decodeProfile, initial, homeRooms } from '../src/model.ts'

test('a small swipe opens or closes the dashboard, but ordinary scrolling below it stays free', () => {
  assert.equal(homeStop(0, 55, 420), 420)
  assert.equal(homeStop(420, 365, 420), 0)
  assert.equal(homeStop(0, 7, 420), 0)
  assert.equal(homeStop(420, 414, 420), 420)
  assert.equal(homeStop(420, 525, 420), undefined)
  assert.equal(homeStop(530, 498, 420), undefined)
})

function load(rooms, who = 1, level = 5) {
  return decodeProfile(
    JSON.stringify({ prefs: { ...initial, who, ready: true, level, homeRooms: rooms }, tasks: [] }),
  ).prefs
}
test('original room defaults for older profiles and fresh installs', () => {
  assert.deepEqual(homeRooms(initial.homeRooms), [0, 1, 2])
  assert.equal(load(undefined).homeRooms, undefined)
  assert.deepEqual(homeRooms(load(undefined).homeRooms), [0, 1, 2])
})
test('companion rooms survive relaunch and stage changes without sharing a selection', () => {
  const saved = load([2, 0, 1])
  for (const level of [0, 1, 2, 3, 4, 5, 6, 7]) {
    for (const who of [0, 1, 2]) {
      const next = load(saved.homeRooms, who, level)
      assert.equal(next.homeRooms[who], [2, 0, 1][who])
    }
  }
  assert.deepEqual(load([2, 2, 2]).homeRooms, [2, 2, 2])
})
test('premium room choices persist independently and malformed Lumi profiles fall back safely', () => {
  const read = (extra) =>
    decodeProfile(
      JSON.stringify({ prefs: { ...initial, ready: true, level: 5, who: 2, ...extra }, tasks: [] }),
    ).prefs
  const saved = read({ homeRooms: [3, 4, 5], lumi: true, lumiRoom: 4 })
  assert.deepEqual(saved.homeRooms, [3, 4, 5])
  assert.equal(saved.lumi, true)
  assert.equal(saved.lumiRoom, 4)
  assert.equal(read({ lumi: true, who: 1 }).lumi, undefined)
  for (const room of [-1, 2.2, 6, '3', null]) assert.equal(read({ lumiRoom: room }).lumiRoom, undefined)
})
test('damaged room preferences cannot break profile loading or address external files', () => {
  assert.deepEqual(load([2, '0', 99, 0]).homeRooms, [2, 1, 2])
  assert.deepEqual(load([-1, 0]).homeRooms, [0, 0, 2])
  assert.deepEqual(load([true, {}, 'https://example.com/image']).homeRooms, [0, 1, 2])
  assert.equal(load('invalid').homeRooms, undefined)
})
test('each selectable language has a picker label, heading and three distinct room names', () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'))
  const labels = read('room-copy')
  assert.equal(labels.length, lastLanguageSlot)
  for (const row of labels) {
    assert.equal(row.length, 5)
    assert.ok(row.every((text) => text.trim().length))
    assert.equal(new Set(row.slice(2)).size, 3)
  }
})
test('room and dashboard endpoint positions keep the mascot between the controls in either direction', () => {
  for (const [width, viewport, header, bubble] of [
    [320, 496, 88, 164],
    [360, 708, 95, 112],
    [452, 898, 122, 142],
    [768, 940, 90, 180],
    [340, 604, 89, 224],
  ]) {
    const compact = Math.min(width * 0.49, viewport * 0.245, 252)
    const layout = homeLayout(width, viewport, header, bubble, compact)
    assert.ok(layout.center - layout.large / 2 >= header + bubble - 0.01)
    assert.ok(layout.center + layout.large / 2 <= layout.expanded - 85.99)
    assert.ok(layout.distance > 0)
    assert.equal(layout.expanded - layout.distance, layout.folded)
    assert.ok(layout.center + layout.shiftY - compact / 2 >= header - 0.01)
    assert.ok(layout.center + layout.shiftY + compact / 2 <= layout.folded - 13.99)
    assert.equal(homeLayout(width, viewport, header, bubble, compact, true).shiftX, -layout.shiftX)
    assert.ok(layout.shiftX + compact / 2 <= width / 2 - 11.99)
  }
})
