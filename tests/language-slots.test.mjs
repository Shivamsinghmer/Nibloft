import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { languageSlot, lastLanguageSlot } from '../src/data/languageSlots.ts'
import { decodeProfile, initial, voiceIndex } from '../src/model.ts'
import { bookKey } from '../src/services/recall.ts'

const rows = JSON.parse(readFileSync('src/data/languages.json', 'utf8'))
const restore = (prefs, tasks = []) => decodeProfile(JSON.stringify({ prefs, tasks }))

test('the picker offers English, Hindi and the original 24 international options in their saved slots', () => {
  assert.deepEqual(
    rows.filter((row) => row[5] !== 'world').map(([code]) => code),
    ['auto', 'en-IN', 'hi-IN'],
  )
  assert.equal(rows.length - 1, 26)
  assert.equal(languageSlot(rows.length - 1), lastLanguageSlot)
  for (const [index, row] of rows.entries()) {
    if (!index) continue
    const slot = languageSlot(index)
    assert.equal(restore({ ...initial, lang: slot }).prefs.lang, slot)
    assert.equal(voiceIndex(1, slot, 0), (36 + slot - 1) * 3)
    if (row[5] === 'world') assert.ok(slot >= 13)
  }
  assert.equal(
    rows.findIndex(([code]) => code === 'es-ES'),
    3,
  )
  assert.equal(languageSlot(3), 13)
  assert.equal(rows.at(-1)[0], 'el-GR')
})

test('retired preferences preserve tasks and the active memory book across restarts', () => {
  const tasks = [{ id: '1', name: 'Revise notes', done: false }]
  for (let lang = 3; lang <= 12; lang++) {
    const previous = { ...initial, ready: true, level: 5, lang }
    const migrated = restore(previous, tasks)
    assert.equal(migrated.prefs.lang, lang === 3 ? 2 : 1)
    assert.deepEqual(migrated.tasks, tasks)
    assert.equal(bookKey(migrated.prefs), bookKey(previous))
    assert.deepEqual(restore(migrated.prefs, tasks), migrated)
    assert.equal(bookKey({ ...migrated.prefs, lang: 13 }), bookKey({ ...previous, lang: 13 }))
  }
  for (const lang of [0, 37, 3.5, '3']) assert.throws(() => restore({ ...initial, lang }), /Invalid profile/)
})
