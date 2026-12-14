const test = require('node:test')
const assert = require('node:assert/strict')
const { chat } = require('../sarvam.cjs')
const { proposal } = require('../tools.cjs')
const call = (name, data) => ({ type: 'function', function: { name, arguments: JSON.stringify(data) } })
const plan = (when) => call('propose_plan', { steps: [{ title: 'Buy fruit', when }], intro: 'Picnic' })
test('Only supported single actions with valid arguments reach the review card', () => {
  for (const tool_calls of [
    [call('send', {})],
    [call('open_activity', { activity: 'settings' })],
    [plan('daily 29:20')],
    [plan('none'), plan('none')],
  ]) {
    assert.throws(() => proposal({ tool_calls }))
  }
  assert.deepEqual(proposal({ tool_calls: [call('show_day', {})] }), { action: { type: 'day' } })
})
test('Requesting a plan enables tool use, without unrequested alerts. Older clients get plain text.', async () => {
  const calls = []
  const request = async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push(body)
    const message = body.tools ? { tool_calls: [plan('daily 11:00')] } : { content: 'hello' }
    return { ok: true, json: async () => ({ choices: [{ message }] }) }
  }
  const messages = () => [
    { role: 'system', content: 'Companion' },
    { role: 'user', content: 'Make a plan for a picnic' },
  ]
  const result = await chat('fake', request, messages(), undefined, '2026-12-14T19:00', true)
  assert.equal(calls[0].tool_choice.function.name, 'propose_plan')
  assert.equal(result.action.steps[0].when, 'none')
  assert.equal(await chat('fake', request, messages()), 'hello')
  assert.equal(calls[1].tools, undefined)
})
