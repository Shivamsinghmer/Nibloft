import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  analyzeVoice,
  animateVoice,
  voiceFrame,
  atTime,
  callTimeline,
  wordCues,
} from '../src/services/articulation.ts'
import { conversationMotion, decodeProfile, initial } from '../src/model.ts'
import { localAction, parseAction, runPlan, localTime } from '../src/services/actions.ts'

const tone = Int16Array.from({ length: 1600 }, (_, i) => 7000 * Math.sin(i / 9))
test('Jaw opens during playback and rests across silence, stalls and pauses', () => {
  const line = callTimeline()
  line.append(new Int16Array(1600))
  line.append(tone)
  assert.equal(line.read(0).open, 0)
  line.sync(0, true, 10)
  assert.equal(line.read(40).open, 0)
  assert.ok(line.read(120).open > 0.6)
  line.sync(2000, false, 120)
  assert.equal(line.read(121).open, 0)
  line.sync(2000, true, 122)
  assert.ok(line.read(122).open > 0)
  assert.equal(line.read(330).open, 0)
  line.sync(3200, true, 350)
  assert.equal(line.read(350).open, 0)
  const wave = analyzeVoice(tone, 22050)
  assert.ok(atTime(wave, 25).open > 0)
  assert.equal(atTime(wave, -1).open, 0)
  assert.equal(atTime(wordCues('m.', 1), 50).open, 0)
})
test('Switching speaker invalidates only the old performance', () => {
  const stop = animateVoice(0, () => ({ open: 1, wide: 1 }), 4)
  const end = animateVoice(2, () => ({ open: 0.5, wide: 0 }), 3)
  stop()
  assert.equal(voiceFrame(0, 123).open, 0)
  assert.equal(voiceFrame(2, 123).motion, 3)
  end()
  assert.equal(voiceFrame(2, 124).open, 0)
})
test('Every bundled clip has articulated speech and silence', () => {
  const cues = JSON.parse(readFileSync('src/data/voice-cues.json', 'utf8'))
  assert.equal(cues.length, 324)
  for (const c of cues) {
    const bytes = Buffer.from(c, 'base64')
    assert.ok(bytes.some((x) => x > 15))
    assert.equal(atTime(bytes, bytes.length * 25).open, 0)
  }
})
test('Conversation changes expression, with listening taking priority', () => {
  assert.equal(conversationMotion('', false, 'We made the team 🎉'), 4)
  assert.equal(conversationMotion('happy', false, "I didn't pass 😢"), 3)
  assert.equal(conversationMotion('', false, 'थक गया'), 6)
  assert.equal(conversationMotion('danger', false, '🎉'), 2)
  assert.equal(conversationMotion('happy', true, '🎉'), 2)
})
const now = +new Date(2026, 11, 14, 19, 14, 37)
test('Reminder times are resolved locally with midnight and next-day rollover', () => {
  assert.equal(localAction('Remind me to call grandma in 10 minutes', now).steps[0].due, now + 600000)
  const step = localAction('Remind me to stretch every day at 8 am', now).steps[0]
  assert.equal(step.daily, true)
  assert.equal(localTime(new Date(step.due)), '2026-12-15T08:00')
  assert.equal(
    localTime(new Date(localAction('Remind me to sleep at 12 am', now).steps[0].due)),
    '2026-12-15T00:00',
  )
  assert.equal(localAction('show my tasks', now).type, 'day')
  assert.equal(localAction('add task pack lunch', now).steps[0].due, undefined)
  assert.equal(localAction('I might need a reminder', now), undefined)
})
test('Unrecognized tools, bad dates and stale times cannot be applied', () => {
  for (const when of ['2026-12-13T20:00', '2027-02-30T17:00', 'in 0', 'daily 26:00']) {
    assert.throws(() => parseAction({ type: 'plan', steps: [{ title: 'Call', when }] }, now))
  }
  assert.throws(() => parseAction({ type: 'send' }, now))
  assert.throws(() => parseAction({ type: 'plan', steps: [] }, now))
})
test('A failed batch rolls back new alerts. A successful run preserves drafts and daily status', async () => {
  const plan = parseAction(
    {
      type: 'plan',
      steps: [
        { title: 'stretch', when: 'daily 08:00' },
        { title: 'eat', when: 'in 10' },
      ],
    },
    Date.now(),
  )
  let stored = []
  const cancelled = []
  const cancel = async (id) => cancelled.push(id)
  const save = async (items) => {
    stored = items
  }
  await assert.rejects(
    runPlan(
      plan,
      plan.steps,
      async (item) => {
        if (!item.daily) throw Error('blocked')
        return 'first'
      },
      cancel,
      save,
    ),
  )
  assert.deepEqual(cancelled, ['first'])
  assert.deepEqual(stored, [])
  await runPlan(plan, plan.steps, async (_, id) => id, cancel, save)
  stored[0].result = 'Try five minutes'
  const { tasks } = decodeProfile(
    JSON.stringify({ prefs: { ...initial, level: 5, ready: true }, tasks: stored }),
  )
  assert.equal(tasks[0].result, stored[0].result)
  assert.equal(tasks[0].daily, true)
  assert.equal(tasks[1].run, plan.id)
  assert.equal(tasks[1].done, false)
  await assert.rejects(runPlan({ ...plan, status: 'dismissed' }, plan.steps, async () => '', cancel, save))
})
