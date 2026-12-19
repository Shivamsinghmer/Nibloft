import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { initial, decodeProfile } from '../src/model.ts'
import { connectedProposal, payload } from '../src/services/connected.ts'
import { voiceProposal } from '../src/services/callActions.ts'
import {
  dateKey,
  freeSlot,
  scheduled,
  needsCheck,
  summarize,
  transfer,
  sameSources,
} from '../src/services/digest.ts'

const at = (h, m = 0) => +new Date(2026, 11, 17, h, m)
const now = at(8, 5),
  day = dateKey(now),
  id = 'a'.repeat(64)
const routine = {
  minute: 480,
  afternoon: true,
  sources: { calendar: id, tasks: id, slack: id, gmail: id, drive: id },
}
const adult = { ...initial, ready: true, level: 5, routine }
function profile(p) {
  return decodeProfile(JSON.stringify({ prefs: { ...adult, ...p }, tasks: [] })).prefs
}
test('only enabled adult profiles retain known device connection IDs', () => {
  assert.deepEqual(profile({}).routine, routine)
  for (const p of [
    { level: 4 },
    { ready: false },
    { routine: { ...routine, sources: { slack: 'wrong', other: id } } },
  ])
    assert.equal(profile(p).routine.sources, undefined)
  assert.equal(sameSources({ tasks: id }, { calendar: id }), false)
  const labels = JSON.parse(readFileSync('src/data/daily-copy.json'))
  assert.equal(labels.length, 36)
  assert.ok(labels.every((x) => x.length > 30))
})
test('local windows include a precheck, one retry after a failed precheck, catch-up and optional afternoon', () => {
  assert.equal(scheduled(undefined, now), undefined)
  assert.equal(needsCheck(routine, at(7, 44)), false)
  assert.equal(needsCheck(routine, at(7, 45)), true)
  const prior = { day, at: at(7, 48) }
  assert.equal(needsCheck(routine, now, prior), false)
  assert.equal(needsCheck(routine, now, { ...prior, failed: true }), true)
  assert.equal(needsCheck(routine, at(10), { ...prior, at: now, failed: true }), false)
  assert.equal(needsCheck(routine, at(14, 45), prior), true)
  assert.equal(needsCheck({ ...routine, afternoon: false }, at(17), prior), false)
  assert.equal(needsCheck(routine, at(17), { ...prior, at: at(15) }), false)
  assert.equal(needsCheck(routine, at(17) + 86400000, prior), true)
})
const entry = (app, text, extra = {}) => ({ app, text, day, accountId: id, ...extra })
test('briefings limit displayed rows, filter completed tasks, other accounts and older Slack history', () => {
  const rows = summarize(
    'tasks',
    id,
    [
      entry('tasks', 'Later', { day: '' }),
      entry('tasks', 'Now'),
      entry('tasks', 'Done', { completed: true }),
      entry('tasks', 'Another account', { accountId: 'b' }),
      entry('tasks', 'Late', { day: '2026-12-15' }),
      entry('tasks', 'Later still', { day: '' }),
    ],
    now,
  )
  assert.equal(rows.count, 4)
  assert.deepEqual(
    rows.rows.map((v) => v.text),
    ['Late', 'Now', 'Later'],
  )
  const msg = (text, delta) => entry('slack', text, { id: String((now - delta) / 1000) })
  const slack = summarize(
    'slack',
    id,
    [msg('Private\u202Etext', 2000), msg('Old', 86401000), msg('New', 500)],
    now,
  )
  assert.deepEqual(
    slack.rows.map((v) => v.text),
    ['New'],
  )
  assert.throws(() => transfer('slack', msg('x\u202Ey', 2000), 'tasks', now))
  const draft = transfer('slack', msg('Review the minutes', 100), 'tasks', now)
  assert.equal(draft.app, 'tasks')
  assert.equal(draft.from, 'slack')
  assert.equal(draft.item, undefined)
  assert.equal(draft.day, day)
})
test('time blocks avoid meetings, reminders and stale or partial data', () => {
  const meeting = entry('calendar', 'Standup', { clock: '09:00', minutes: 30 })
  const event = summarize('calendar', id, [meeting, { ...meeting, clock: '07:00' }], now)
  assert.equal(event.count, 1)
  assert.equal(freeSlot(event, now), '08:15')
  assert.equal(freeSlot(event, now, [at(8, 30)]), '09:45')
  assert.equal(freeSlot(event, at(10)), undefined)
  assert.equal(freeSlot({ ...event, full: true }, now), undefined)
  assert.equal(freeSlot(summarize('calendar', id, [entry('calendar', 'Away')], now), now), undefined)
  assert.equal(transfer('tasks', entry('tasks', 'Prepare slides'), 'calendar', now, '09:45').clock, '09:45')
})
test('chat and voice route explicit transfers to a read proposal and never directly write', () => {
  const ctx = {
    level: 5,
    t: (s) => s,
    briefing: '',
    tasks: [],
    intent: '',
    listening: false,
    memoryReady: true,
  }
  for (const [query, from, to] of [
    ['Turn a Slack message into a Google Task', 'slack', 'tasks'],
    ['Create a Google Task from a Slack message', 'slack', 'tasks'],
    ['Schedule a Google Task on my calendar', 'tasks', 'calendar'],
    ['Share my calendar event to Slack', 'calendar', 'slack'],
    ['Copy a Slack message to Google Calendar', 'slack', 'calendar'],
    ['Turn my calendar event into a task', 'calendar', 'tasks'],
    ['Share a Google Task to Slack', 'tasks', 'slack'],
  ]) {
    const typed = connectedProposal(query, 5, now)
    assert.ok(typed?.external?.lookup, query)
    assert.equal(typed.external.app, from)
    assert.equal(typed.external.transferTo, to)
    assert.equal(payload(typed.external, now), undefined)
    assert.deepEqual(voiceProposal('Hey Folio, ' + query, ctx, now), typed)
    assert.equal(connectedProposal(query, 4, now), undefined)
  }
  for (const [q, k] of [
    ['Set up daily checks', 'routine'],
    ['Check my calendar, tasks and Slack', 'brief'],
  ]) {
    assert.equal(connectedProposal(q, 5, now)?.key, k)
    assert.equal(voiceProposal(q, ctx, now)?.key, k)
  }
})

test('background worker uses read-only calls, checks identity, avoids duplicate requests and clears revoked data', async (t) => {
  // This fixture covers migration from legacy preview pairings.
  const previous = process.env.EXPO_PUBLIC_STUDENT_ONLY
  process.env.EXPO_PUBLIC_STUDENT_ONLY = '0'
  t.after(() => {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_STUDENT_ONLY
    else process.env.EXPO_PUBLIC_STUDENT_ONLY = previous
  })
  const values = new Map(),
    calls = [],
    notices = []
  let account = adult,
    registered = false,
    run
  const origin = 'https://example.invalid'
  const setPair = (providers) => values.set('pair', JSON.stringify({ origin, providers, code: 'test' }))
  setPair(['OpenAI'])
  for (const app of Object.keys(routine.sources))
    values.set(
      'nibloft.connected.v1.' + app,
      JSON.stringify({ app, origin, id, handle: 'sealed', label: 'test', twoWay: true }),
    )
  globalThis.dailyMocks = {
    store: {
      getItemAsync: async (k) => values.get(k) ?? null,
      setItemAsync: async (k, v) => values.set(k, v),
      deleteItemAsync: async (k) => values.delete(k),
    },
    register: async () => {
      registered = true
    },
    unregister: async () => {
      registered = false
    },
    registered: async () => registered,
    define: (_job, exec) => {
      run = exec
    },
    restore: async () => ({ prefs: account }),
    totals: (v) => notices.push(v),
    origin,
    connect: async (input, signal, code) => {
      assert.equal(code, 'test')
      calls.push(input.op)
      if (input.op === 'history')
        return { items: [{ id: (now / 1000 - 3).toFixed(6), text: 'Review notes', version: 'one' }] }
      if (input.op === 'refresh') return { access: 'short' }
      throw Error('unexpected operation')
    },
  }
  const stubs = {
    'expo-secure-store':
      'export const {getItemAsync,setItemAsync,deleteItemAsync}=m.store;export const WHEN_UNLOCKED_THIS_DEVICE_ONLY=1',
    'expo-crypto': '',
    'expo-application': 'export const applicationId="app.nibloft.companion"',
    'expo-web-browser': 'export const openAuthSessionAsync=()=>{}',
    'expo-task-manager': 'export const defineTask=m.define,isTaskRegisteredAsync=m.registered',
    'expo-background-task':
      'export const registerTaskAsync=m.register,unregisterTaskAsync=m.unregister,BackgroundTaskResult={Success:1,Failed:2}',
    'react-native': 'export const Platform={OS:"android"},NativeModules={NibloftBriefing:{totals:m.totals}}',
    './storage': 'export const restore=m.restore',
    './api': 'export const api=m.origin,hosted=true,registerStudentToken=()=>{},connectionRequest=m.connect',
    './pairingKey': "export const pairingKey='pair'",
  }
  const hooks = registerHooks({
    resolve(spec, context, next) {
      if (Object.hasOwn(stubs, spec))
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent('const m=globalThis.dailyMocks;' + stubs[spec]),
        }
      if (spec.startsWith('./') && !spec.endsWith('.ts')) return next(spec + '.ts', context)
      return next(spec, context)
    },
  })
  t.after(() => {
    hooks.deregister()
    delete globalThis.dailyMocks
  })
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url, opt) => {
    calls.push(opt.method || 'GET')
    const u = new URL(url)
    if (u.hostname === 'gmail.googleapis.com') {
      if (u.pathname.endsWith('/abc')) {
        assert.equal(u.searchParams.get('format'), 'metadata')
        return Response.json({
          id: 'abc',
          internalDate: String(now),
          payload: { headers: [{ name: 'Subject', value: 'Lecture' }] },
        })
      }
      assert.equal(u.searchParams.get('q'), 'in:inbox is:unread')
      return Response.json({ messages: [{ id: 'abc' }] })
    }
    if (u.pathname === '/drive/v3/files') {
      assert.equal(u.searchParams.get('q'), 'trashed = false')
      return Response.json({
        files: [{ name: 'Class notes', id: 'file-1', modifiedTime: new Date(now).toISOString() }],
      })
    }
    return { ok: true, json: async () => ({ items: [], nextPageToken: 'more' }) }
  })
  const { configureChecks, dailyChecks, markReview } = await import('../src/services/dailyChecks.ts')
  await configureChecks(routine.sources)
  assert.ok(registered)
  // Never fall back to an old preview credential after a student signs in.
  const owner = '00000000-0000-4000-8000-000000000001'
  const studentKey = 'nibloft.student.v1'
  values.set(studentKey, JSON.stringify({ origin, owner, email: 'example@example.org', refresh: 'rotation' }))
  const { accountFor } = await import('../src/services/accounts.ts')
  const accountKey = 'nibloft.connected.v1.slack'
  const saved = values.get(accountKey)
  assert.equal(await accountFor('slack'), null)
  values.set(accountKey, JSON.stringify({ ...JSON.parse(saved), owner }))
  assert.equal((await accountFor('slack')).id, id)
  values.set(accountKey, JSON.stringify({ ...JSON.parse(saved), owner: owner.slice(0, -1) + '2' }))
  assert.equal(await accountFor('slack'), null)
  values.set(accountKey, saved)
  await run()
  assert.deepEqual(calls, [])
  values.set(studentKey, JSON.stringify({ origin, owner }))
  values.set('pair', JSON.stringify({ origin, providers: ['OpenAI'], code: 'student:' + owner }))
  await run()
  assert.deepEqual(calls, [])
  values.delete(studentKey)
  await run()
  assert.deepEqual(calls, [])
  setPair([])
  await run()
  setPair(['OpenAI'])
  await dailyChecks('scheduled', { tasks: id })
  assert.deepEqual(calls, [])
  await Promise.all([run(), run()])
  assert.deepEqual(calls.sort(), [
    'GET',
    'GET',
    'GET',
    'GET',
    'GET',
    'history',
    'refresh',
    'refresh',
    'refresh',
    'refresh',
  ])
  const report = await dailyChecks('cached')
  assert.equal(report.calendar.full, true)
  assert.equal(report.gmail.rows[0].text, 'Lecture')
  assert.equal(report.drive.rows[0].text, 'Class notes')
  assert.doesNotMatch(JSON.stringify(notices), /Class notes|Lecture/)
  assert.equal(report.slack.rows[0].text, 'Review notes')
  assert.ok(!JSON.stringify(notices).includes('Review notes'))
  account = {
    ...adult,
    routine: { ...routine, automation: { plan: true, route: ['gmail', 'slides', 'slack'] } },
  }
  await configureChecks(routine.sources)
  calls.length = 0
  await Promise.all([run(), run()])
  const pending = await dailyChecks('cached')
  assert.equal(pending.prepared.waiting, 'gmail')
  assert.ok(pending.prepared.blocks.some((b) => b.app === 'slack'))
  assert.equal(pending.gmail.rows[0].ref.id, 'abc')
  assert.equal(calls.length, 10)
  assert.ok(calls.every((op) => ['history', 'refresh', 'GET'].includes(op)))
  assert.doesNotMatch(JSON.stringify(notices), /abc|Lecture|Review notes|Class notes/)
  const key = 'nibloft.connected.daily.v1.pending'
  assert.equal(JSON.parse(values.get(key)).waiting, 'gmail')
  await markReview(pending.prepared.occurrence, 'saved')
  await run()
  assert.equal((await dailyChecks('cached')).prepared.waiting, undefined)
  assert.equal((await dailyChecks('cached')).prepared.outcome, 'saved')
  values.delete('nibloft.connected.v1.slack')
  assert.equal((await dailyChecks('scheduled')).slack, undefined)
  account = { ...adult, routine: undefined }
  assert.deepEqual(await dailyChecks('approved', routine.sources), {})
  assert.equal(calls.length, 10)
  await configureChecks()
  assert.equal(registered, false)
  assert.equal(notices.at(-1), null)
  assert.ok(![...values.keys()].some((k) => k.startsWith('nibloft.connected.daily.')))
})
