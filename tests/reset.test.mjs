import { lastLanguageSlot } from '../src/data/languageSlots.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ownedData, resetMarker, resetPlan } from '../src/services/resetPlan.ts'
import { createCloud } from '../src/services/cloud.ts'
import { Alert, currentDialog, decideDialog, discardDialogs } from '../src/services/dialogs.ts'
import { decodeProfile, initial } from '../src/model.ts'

test('reset targets only the profile and locally owned content across all stages', () => {
  const data = [
    'nibloft.mobile.v1',
    'nibloft.note.v1.5.1.0',
    'nibloft.cards.1.3.4',
    'nibloft.study.1.1.2',
    'nibloft.pairs.1.6',
  ]
  assert.deepEqual(ownedData([...data, resetMarker, 'external', 'other.nibloft.mobile.v1']), data)
  const fresh = decodeProfile(null)
  assert.deepEqual(fresh.tasks, [])
  assert.deepEqual(fresh.prefs, initial)
})
test('a failed reset stays pending until every operation succeeds', async () => {
  const log = []
  const names = ['mark', 'drain', 'stopAlerts', 'forget', 'clear', 'finish']
  const steps = Object.fromEntries(
    names.map((name) => [
      name,
      async () => {
        log.push(name)
      },
    ]),
  )
  for (const stop of names.slice(0, -1)) {
    log.length = 0
    await assert.rejects(
      resetPlan({
        ...steps,
        [stop]: async () => {
          throw Error('device')
        },
      }),
    )
    assert.deepEqual(log, names.slice(0, names.indexOf(stop)))
  }
  log.length = 0
  await resetPlan(steps)
  assert.deepEqual(log, names)
})
test('forgetting a device drops the owner locally without issuing a remote delete', async () => {
  let saved = JSON.stringify({ token: 'placeholder', owner: 'a'.repeat(36) })
  const client = createCloud({
    read: async () => saved,
    write: async (v) => {
      saved = v
    },
  })
  assert.ok(await client.cachedOwner())
  await client.forgetDevice()
  assert.equal(saved, null)
  assert.equal(await client.cachedOwner(), '')
})
test('a dismissal never grants approval, and duplicate taps cannot run a reset twice', () => {
  let count = 0
  const show = () => {
    Alert.alert('Start over', 'warning', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase', style: 'destructive', onPress: () => count++ },
    ])
    return currentDialog()
  }
  decideDialog(show())
  decideDialog(show(), 0)
  const old = show()
  discardDialogs()
  decideDialog(old, 1)
  assert.equal(count, 0)
  const selected = show()
  decideDialog(selected, 1)
  decideDialog(selected, 1)
  assert.equal(count, 1)
})
test('every language has a separate confirmation label and warning', () => {
  const json = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url)))
  const rows = json('reset-copy')
  assert.equal(rows.length, lastLanguageSlot)
  for (const [start, warning, confirm] of rows) {
    assert.ok(start && confirm && warning.length > 40)
    assert.notEqual(start, confirm)
  }
})
