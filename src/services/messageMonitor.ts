import * as SecureStore from 'expo-secure-store'
import * as Background from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { AppRegistry, NativeModules, Platform } from 'react-native'
import { names } from '../model'
import copy from '../data/alert-copy.json'
import { accountFor, checkImportant } from './accounts'
import { api } from './api'
import { pairingKey } from './pairingKey'
import { readPairing, liveEligible } from './livePreference'
import { restore } from './storage'
import {
  channels,
  emptyWatch,
  failureCode,
  lifetime,
  mergeMessages,
  type Monitor,
  type Channel,
  type Preference,
} from './importantMessages'
import type { Draft } from './connected'

const job = 'nibloft.important.v1'
const notification = 'nibloft-message-review'
export type SignalStatus = { allowed: boolean; gmail: boolean; slack: boolean }
export const signals = NativeModules.NibloftSignals as
  | { sync(gmail: boolean, slack: boolean): void; status(): Promise<SignalStatus>; settings(): Promise<void> }
  | undefined
const observers = new Set<(data: Monitor) => void>()
export function onMessageSignal(update: (data: Monitor) => void) {
  observers.add(update)
  return () => observers.delete(update)
}
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
let serial = Promise.resolve()
let active: AbortController | undefined
function queue<T>(fn: () => Promise<T>) {
  const task = serial.then(fn)
  serial = task.then(
    () => {},
    () => {},
  )
  return task
}
async function read(): Promise<Monitor> {
  const raw = await SecureStore.getItemAsync(job)
  return raw ? JSON.parse(raw) : { rules: {}, preferred: 'both' }
}
async function store(data: Monitor) {
  if (!channels.some((c) => data.rules[c])) await SecureStore.deleteItemAsync(job)
  else await SecureStore.setItemAsync(job, JSON.stringify(data), options)
  signals?.sync(!!data.rules.gmail, !!data.rules.slack)
}
async function eligibility() {
  const { prefs } = await restore()
  if (!liveEligible(prefs.ready, prefs.level, false)) return
  const pair = readPairing(await SecureStore.getItemAsync(pairingKey), api)
  if (pair.providers.length && pair.code) return { code: pair.code, lang: prefs.lang, who: prefs.who }
}
async function matches(c: Channel, id: string) {
  const a = await accountFor(c)
  return a?.id === id && (c !== 'slack' || a.twoWay)
}
async function clearNotice() {
  const n = await import('expo-notifications')
  await n.dismissNotificationAsync(notification).catch(() => {})
}
async function permissions(ask: boolean, title: string) {
  const n = await import('expo-notifications')
  if (Platform.OS === 'android' && ask)
    await n.setNotificationChannelAsync(notification, {
      name: title,
      importance: n.AndroidImportance.HIGH,
      sound: 'nibloft_chime.wav',
      lockscreenVisibility: n.AndroidNotificationVisibility.PRIVATE,
    })
  let p = await n.getPermissionsAsync()
  if (!p.granted && ask && p.canAskAgain) p = await n.requestPermissionsAsync()
  if (!p.granted) return false
  return (
    Platform.OS !== 'android' ||
    (await n.getNotificationChannelAsync(notification))?.importance !== n.AndroidImportance.NONE
  )
}
async function publish(data: Monitor, user: { lang: number; who: number }) {
  const label = copy[user.lang - 1] ?? copy[0]
  const items = channels.flatMap((k) => data.rules[k]?.items ?? [])
  if (!items.length) return clearNotice()
  if (!channels.some((k) => data.rules[k]?.notify) || !(await permissions(false, label[0]))) return
  const n = await import('expo-notifications')
  // A notification carries no source text, IDs, account labels, links or approval authority.
  await n.scheduleNotificationAsync({
    identifier: notification,
    content: {
      title: label[0],
      subtitle: names[user.who],
      body: label[1] + ' · ' + items.length,
      data: { messageReview: true },
      sound: 'nibloft_chime.wav',
    },
    trigger: Platform.OS === 'android' ? { channelId: notification } : null,
  })
  for (const c of channels) if (data.rules[c]) data.rules[c]!.notify = false
  await store(data)
}
async function registration(enabled: boolean) {
  const registered = await TaskManager.isTaskRegisteredAsync(job)
  if (enabled && !registered) await Background.registerTaskAsync(job, { minimumInterval: 15 })
  if (!enabled && registered) await Background.unregisterTaskAsync(job)
}
export type Grants = Partial<Record<Channel, string>>
// Called only after the settings preview has shown the exact source accounts.
export async function configureMonitor(grants: Grants, preferred: Preference, title: string) {
  const enable = channels.some((k) => grants[k])
  if (enable && !(await permissions(true, title))) throw Error('permission')
  active?.abort()
  return queue(async () => {
    const data = await read()
    if (enable && !(await eligibility())) throw Error('stale')
    for (const source of channels) {
      const id = grants[source]
      if (!id) delete data.rules[source]
      else {
        if (!(await matches(source, id))) throw Error('stale')
        if (data.rules[source]?.accountId !== id) data.rules[source] = emptyWatch(id, Date.now())
      }
    }
    data.preferred = preferred
    if (enable) await registration(true)
    await store(data)
    if (!enable) await registration(false)
    await clearNotice()
    return data
  })
}
export function resetMonitor() {
  active?.abort()
  return queue(async () => {
    await SecureStore.deleteItemAsync(job)
    signals?.sync(false, false)
    await clearNotice()
    await registration(false)
  })
}
export function removeMonitor(source?: Channel) {
  active?.abort()
  return queue(async () => {
    const data = await read()
    if (!Object.keys(data.rules).length) return
    if (source) delete data.rules[source]
    else data.rules = {}
    await store(data)
    await clearNotice()
    if (!Object.keys(data.rules).length) await registration(false)
  })
}
export function checkMessages(mode: 'cached' | 'auto' | 'manual' | readonly Channel[] = 'auto') {
  return queue(async (): Promise<Monitor> => {
    const data = await read()
    if (!Object.keys(data.rules).length) {
      signals?.sync(false, false)
      return data
    }
    const triggered = typeof mode !== 'string'
    if (triggered && (!(await signals?.status())?.allowed || !mode.some((c) => data.rules[c]))) return data
    const user = await eligibility()
    if (!user) return { rules: {}, preferred: 'both' }
    const controller = new AbortController()
    active = controller
    const deadline = setTimeout(() => controller.abort(), 24000)
    const now = Date.now()
    try {
      await Promise.all(
        channels.map(async (source) => {
          const rule = data.rules[source]
          if (!rule) return
          if (!(await matches(source, rule.accountId))) {
            delete data.rules[source]
            return
          }
          rule.items = rule.items.filter((item) => item.at <= now && now - item.at < lifetime)
          if (
            mode === 'cached' ||
            (triggered && !mode.includes(source)) ||
            (mode === 'auto' && now - rule.attempt < 4 * 60000)
          )
            return
          const since = Math.max(rule.since, rule.checked - 120000, now - lifetime)
          if (triggered) rule.lastSignal = now
          try {
            const result = await checkImportant(source, rule.accountId, since, user.code, controller.signal)
            data.rules[source] = mergeMessages(source, rule, result.rows, now, result.limited)
          } catch (error) {
            rule.failed = true
            rule.failureCode = failureCode(error)
            rule.attempt = now
          }
          if (!(await matches(source, rule.accountId))) delete data.rules[source]
        }),
      )
      if (controller.signal.aborted || (await eligibility())?.code !== user.code) throw Error('stale')
      await store(data)
      if (!Object.keys(data.rules).length) {
        await clearNotice()
        await registration(false)
      } else if (mode !== 'cached' && !controller.signal.aborted) await publish(data, user)
      if (triggered) for (const update of observers) update(data)
      return data
    } finally {
      clearTimeout(deadline)
      active = undefined
    }
  })
}
export function dismissMessage(source: Channel, key: string) {
  return queue(async () => {
    const data = await read()
    const rule = data.rules[source]
    if (rule) rule.items = rule.items.filter((item) => item.key !== key)
    await store(data)
    await clearNotice()
    return data
  })
}
// Consume the pending suggestion before the first outgoing call. A lost response must not replay it.
export function withAlertApproval<T>(draft: Draft, submit: () => Promise<T>) {
  return queue(async () => {
    const alert = draft.alert,
      source = draft.from
    const data = await read()
    if (
      !alert ||
      (source !== 'gmail' && source !== 'slack') ||
      !['tasks', 'calendar'].includes(draft.app) ||
      draft.item ||
      draft.lookup ||
      draft.google
    )
      throw Error('review')
    const watch = data.rules[source]
    const item = watch?.items.find((v) => v.key === alert.key)
    if (
      !watch ||
      (data.preferred !== 'both' && data.preferred !== draft.app) ||
      !Number.isFinite(alert.expires) ||
      !!draft.workflow ||
      watch.accountId !== draft.sourceId ||
      !item ||
      item.source !== source ||
      alert.summary !== item.summary ||
      !(await eligibility()) ||
      !(await matches(source, watch.accountId)) ||
      alert.expires <= Date.now() ||
      item.at > Date.now() ||
      Date.now() - item.at >= lifetime
    )
      throw Error('stale')
    watch.items = watch.items.filter((v) => v !== item)
    await store(data)
    const result = await submit()
    if (result === 'rejected' || result === 'stale') {
      watch.items.push(item)
      await store(data)
    } else await clearNotice()
    return result
  })
}
TaskManager.defineTask(job, async () => {
  try {
    await checkMessages()
    return Background.BackgroundTaskResult.Success
  } catch {
    return Background.BackgroundTaskResult.Failed
  }
})

// Native input is a wake-up hint. Never accept message text, account IDs,
// destinations or actions from a notification.
if (Platform.OS === 'android' && signals) {
  AppRegistry.registerHeadlessTask('NibloftMessageSignal', () => async (hint: unknown) => {
    if (!hint || typeof hint !== 'object') return
    const sources = channels.filter(
      (c) => Object.prototype.hasOwnProperty.call(hint, c) && (hint as Record<string, unknown>)[c] === true,
    )
    if (sources.length) await checkMessages(sources).catch(() => {})
  })
}
