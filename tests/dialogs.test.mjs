import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Alert, currentDialog, decideDialog, subscribeDialogs } from '../src/services/dialogs.ts'

test('a dismissal never runs a write, and a double tap cannot resolve the next dialog', () => {
  const completed = []
  const actions = [
    { text: 'Cancel', style: 'cancel', onPress: () => completed.push('cancel') },
    { text: 'Save', onPress: () => completed.push('save') },
  ]
  Alert.alert('Review', 'First', actions)
  Alert.alert('Review', 'Second', actions)
  const one = currentDialog()
  decideDialog(one, 5)
  assert.equal(currentDialog(), one)
  decideDialog(one)
  const two = currentDialog()
  assert.equal(two.message, 'Second')
  decideDialog(one, 1)
  assert.deepEqual(completed, ['cancel'])
  decideDialog(two, 1)
  decideDialog(two, 1)
  assert.deepEqual(completed, ['cancel', 'save'])
  assert.equal(currentDialog(), undefined)
})

test('duplicate notices collapse, choices persist in order, chained notices arrive once', () => {
  const changes = []
  const off = subscribeDialogs(() => changes.push(currentDialog()?.title))
  Alert.alert('Offline')
  Alert.alert('Offline')
  const options = [{ text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Done') }]
  Alert.alert('Remove', 'Check this item', options)
  options[0].onPress = () => assert.fail('actions mutated after presentation')
  decideDialog(currentDialog())
  assert.equal(currentDialog().title, 'Remove')
  decideDialog(currentDialog(), 0)
  assert.equal(currentDialog().title, 'Done')
  off()
  decideDialog(currentDialog())
  assert.deepEqual(changes, ['Offline', 'Remove', undefined, 'Done'])
  assert.equal(currentDialog(), undefined)
})

test('the account and content stay bound to one approval when a second arrives', () => {
  const calls = []
  const details = [
    { icon: 'key', label: 'Slack', value: 'Group · #seminar', active: true },
    { icon: 'chat', label: 'Check the result', value: 'Meeting at noon', active: true },
  ]
  const buttons = [
    { text: 'Edit' },
    { text: 'Cancel', style: 'cancel', onPress: () => calls.push('cancel') },
    { text: 'Send', onPress: () => calls.push('send') },
  ]
  Alert.alert('Send · Slack', '', buttons, details)
  const first = currentDialog()
  details[0].value = 'Group · #design'
  details[1].value = 'New time'
  Alert.alert('Send · Slack', '', buttons, details)
  assert.deepEqual(
    first.details.map((d) => d.value),
    ['Group · #seminar', 'Meeting at noon'],
  )
  decideDialog(first, 0)
  decideDialog(first, 2)
  assert.equal(currentDialog().details[0].value, 'Group · #design')
  decideDialog(currentDialog())
  assert.deepEqual(calls, ['cancel'])
})
