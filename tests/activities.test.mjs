import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { emptyRound, pairBoard, flip, localDay, reviewCard, faces } from '../src/services/activities.ts'
import { initial, decodeProfile } from '../src/model.ts'

test('New profiles resume setup, existing students do not get pushed through it again', () => {
  const read = (prefs) =>
    decodeProfile(JSON.stringify({ prefs: { ...initial, level: 5, ready: true, ...prefs }, tasks: [] })).prefs
  assert.equal(read({ setup: true }).setup, true)
  assert.equal(read({ setup: true, deviceFirst: true }).deviceFirst, true)
  assert.equal(read({ deviceFirst: true }).deviceFirst, true)
  assert.equal(read({}).deviceFirst, undefined)
  for (const prefs of [{}, { setup: false }, { setup: 1 }, { setup: true, ready: false }])
    assert.equal(read(prefs).setup, undefined)
})
test('All age boards have exact pairs, stable daily seeds and shuffled replays', () => {
  for (const n of [3, 6, 8]) {
    const board = pairBoard(105, n, 0)
    assert.equal(board.length, 2 * n)
    assert.deepEqual(board, pairBoard(105, n, 0))
    assert.notDeepEqual(board, pairBoard(106, n, 0))
    assert.notDeepEqual(board, pairBoard(105, n, 1))
    let state = emptyRound
    for (const face of new Set(board)) {
      assert.equal(board.filter((v) => v === face).length, 2)
      const first = board.indexOf(face)
      state = flip(board, state, first)
      assert.equal(flip(board, state, first), state)
      state = flip(board, state, board.lastIndexOf(face))
      assert.equal(flip(board, state, first), state)
    }
    assert.equal(state.moves, n)
    assert.equal(state.matched.length, board.length)
  }
})
test('Wrong pairs lock input until the preview is hidden', () => {
  const board = ['a', 'b', 'a', 'b']
  const shown = flip(board, flip(board, emptyRound, 0), 1)
  assert.equal(shown.moves, 1)
  assert.deepEqual(shown.matched, [])
  assert.equal(flip(board, shown, 2), shown)
  assert.equal(flip(board, emptyRound, -1), emptyRound)
})
test('Known cards get spaced practice. Missed ones repeat today, with no midnight rollover bug', () => {
  const today = localDay(new Date(2026, 11, 31, 23, 59, 59))
  const card = { id: 2, front: 'prompt', back: 'answer', interval: 0, due: today }
  const one = reviewCard(card, true, today)
  assert.equal(one.due, localDay(new Date(2027, 0, 1)))
  const two = reviewCard(one, true, one.due)
  assert.equal(two.due, today + 3)
  assert.equal(reviewCard({ ...two, interval: 20 }, true, today).interval, 30)
  assert.deepEqual(reviewCard(two, false, today), card)
})
test('Every activity label and game face is available offline', () => {
  const json = (file) => JSON.parse(readFileSync(new URL('../src/data/' + file + '.json', import.meta.url)))
  const labels = json('activity-copy')
  assert.equal(labels.length, lastLanguageSlot)
  for (const row of labels) assert.ok(row.length === 11 && row.every(Boolean))
  const icons = json('hugeicons')
  for (const face of faces) assert.ok(icons[face])
})
