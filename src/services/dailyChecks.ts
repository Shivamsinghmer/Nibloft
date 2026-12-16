import * as SecureStore from 'expo-secure-store'
import * as Background from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { NativeModules } from 'react-native'
import { accountFor, scheduledRead } from './accounts'
import { api } from './api'
import { pairingKey } from './pairingKey'
import { liveEligible, readPairing } from './livePreference'
import { restore } from './storage'
import { apps, type AppKey } from './connected'
import { dateKey, needsCheck, sameSources, sources, summarize, type Digest } from './digest'
import { prepareDay, type DailyReport } from './scheduledPlans'
import { service } from './routineSpec'
import type { Sources } from './day'

const job = 'nibloft.connected.daily.v1'
const preparedKey = job + '.pending'
const key = (app: AppKey) => job + '.' + app
const native = NativeModules.NibloftBriefing
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
let active: AbortController | undefined
let serial = Promise.resolve()
function queue<T>(fn: () => Promise<T>) {
  const next = serial.then(fn)
  serial = next.then(
    () => {},
    () => {},
  )
  return next
}
async function approval() {
  const { prefs, tasks } = await restore()
  const routine = prefs.routine
  if (!liveEligible(prefs.ready, prefs.level, false) || !routine?.sources) return
  const pair = readPairing(await SecureStore.getItemAsync(pairingKey), api)
  if (!pair.providers.length || !pair.code) return
  return { routine, code: pair.code, tasks: tasks ?? [] }
}
async function stored(app: AppKey, id: string, now: number): Promise<Digest | undefined> {
  const raw = await SecureStore.getItemAsync(key(app))
  if (!raw) return
  const value: Digest = JSON.parse(raw)
  if (value.accountId === id && value.app === app && value.day === dateKey(now) && value.at <= now)
    return value
  await SecureStore.deleteItemAsync(key(app))
}
export function clearDigest(app: AppKey) {
  active?.abort()
  return queue(async () => {
    native?.totals?.(null)
    await SecureStore.deleteItemAsync(preparedKey)
    await SecureStore.deleteItemAsync(key(app))
  })
}
const receiptKey = job + '.review'
export function markReview(occurrence: string, outcome: 'saved' | 'unknown') {
  return queue(() => SecureStore.setItemAsync(receiptKey, JSON.stringify({ occurrence, outcome }), options))
}
export function configureChecks(grants?: Sources) {
  active?.abort()
  return queue(async () => {
    native?.totals?.(null)
    await SecureStore.deleteItemAsync(preparedKey)
    await SecureStore.deleteItemAsync(receiptKey)
    for (const app of sources) await SecureStore.deleteItemAsync(key(app))
    const registered = await TaskManager.isTaskRegisteredAsync(job)
    if (grants && Object.keys(grants).length) {
      if (!registered) await Background.registerTaskAsync(job, { minimumInterval: 15 })
    } else if (registered) await Background.unregisterTaskAsync(job)
  })
}
export function dailyChecks(mode: 'scheduled' | 'cached' | 'approved' = 'scheduled', expected?: Sources) {
  return queue(async (): Promise<DailyReport> => {
    const auth = await approval()
    if (!auth || (expected && !sameSources(auth.routine.sources, expected))) return {}
    const { routine, code } = auth
    const grants = routine.sources!
    const now = Date.now(),
      day = dateKey(now)
    const controller = new AbortController()
    active = controller
    const timer = setTimeout(() => controller.abort(), 24000)
    const report: DailyReport = {}
    try {
      await Promise.all(
        sources.map(async (app) => {
          const id = grants[app]
          if (!id) return
          const account = await accountFor(app)
          if (!account || account.id !== id || (app === 'slack' && !account.twoWay)) {
            await SecureStore.deleteItemAsync(key(app))
            return
          }
          const previous = await stored(app, id, now)
          if (mode === 'cached' || (mode === 'scheduled' && !needsCheck(routine, now, previous))) {
            if (previous) report[app] = previous
            return
          }
          if (controller.signal.aborted) return
          let digest: Digest
          try {
            const { rows, partial } = await scheduledRead(app, id, day, code, controller.signal)
            digest = summarize(
              app,
              id,
              rows,
              now,
              !!routine.automation?.route && service(routine.automation.route[0]) === app,
            )
            if (partial) digest.full = true
          } catch {
            digest = { app, accountId: id, day, at: now, rows: [], count: 0, failed: true }
          }
          const fresh = await approval()
          if (
            controller.signal.aborted ||
            fresh?.code !== code ||
            JSON.stringify(fresh.routine) !== JSON.stringify(routine) ||
            (await accountFor(app))?.id !== id ||
            dateKey(Date.now()) !== day
          )
            return
          await SecureStore.setItemAsync(key(app), JSON.stringify(digest), options)
          report[app] = digest
        }),
      )
      if (controller.signal.aborted) return {}
      if (routine.automation) {
        const current = await approval()
        if (
          !current ||
          current.code !== code ||
          JSON.stringify(current.routine) !== JSON.stringify(routine) ||
          controller.signal.aborted ||
          dateKey(Date.now()) !== day
        )
          return {}
        const preview = prepareDay(routine, report, current.tasks, now)
        if (preview) {
          if (preview.occurrence) {
            const raw = await SecureStore.getItemAsync(receiptKey)
            const last = raw && JSON.parse(raw)
            if (last?.occurrence === preview.occurrence) {
              preview.outcome = last.outcome
              delete preview.waiting
            }
          }
          const saved = await SecureStore.getItemAsync(preparedKey)
          const prior = saved && JSON.parse(saved)
          if (
            prior &&
            prior.day === preview.day &&
            prior.at <= now &&
            prior.occurrence === preview.occurrence &&
            prior.outcome === preview.outcome &&
            prior.waiting === preview.waiting &&
            JSON.stringify(prior.blocks) === JSON.stringify(preview.blocks)
          )
            report.prepared = prior
          else {
            report.prepared = preview
            if (mode !== 'cached')
              await SecureStore.setItemAsync(preparedKey, JSON.stringify(preview), options)
          }
        } else if (mode !== 'cached') await SecureStore.deleteItemAsync(preparedKey)
      }
      if (mode !== 'cached') {
        const counts: Record<string, number> = { at: now }
        for (const app of sources) {
          const result = report[app]
          if (result && !result.failed && now - result.at < 3600000) {
            counts[apps[app]] = result.count
            counts.at = Math.min(counts.at, result.at)
          }
        }
        if (report.prepared)
          counts.pending = report.prepared.blocks.length + Number(!!report.prepared.waiting)
        if (!controller.signal.aborted) native?.totals?.(JSON.stringify(counts))
      }
      return report
    } finally {
      clearTimeout(timer)
      active = undefined
    }
  })
}

TaskManager.defineTask(job, async () => {
  try {
    await dailyChecks()
    return Background.BackgroundTaskResult.Success
  } catch {
    return Background.BackgroundTaskResult.Failed
  }
})
