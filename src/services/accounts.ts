import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { openAuthSessionAsync } from 'expo-web-browser'
import { importantMail, type Channel } from './importantMessages'
import { verifyFlow } from './workflows'
import type { Entry } from './lookups'
import { prepareGoogle, writeGoogle, type GoogleWork } from './googleWrites'
import { api, connectionRequest } from './api'
import { student, studentOnly } from './student'
import { billingSandbox, receiptFor, scheme } from './buildChannel'
import { readApproved, submit, type Account, type AppKey, type Draft } from './connected'
export const googleKeys = ['gmail', 'calendar', 'tasks', 'drive'] as const
const key = (app: AppKey | 'google') => 'nibloft.connected.v1.' + app
const random = () => Crypto.randomUUID().replace(/-/g, '') + Crypto.randomUUID().replace(/-/g, '')
const callback = scheme + '://connect'

async function broker(input: object, signal: AbortSignal, code?: string) {
  const job = new AbortController()
  const stop = () => job.abort()
  if (signal.aborted) throw Error('cancelled')
  signal.addEventListener('abort', stop)
  const timer = setTimeout(stop, 18000)
  try {
    return await connectionRequest(input, job.signal, code)
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}
export async function accountFor(app: AppKey): Promise<Account | null> {
  const current = await student.read()
  if (current ? !current.refresh : studentOnly) return null
  if (app !== 'slack') {
    const combined = await SecureStore.getItemAsync(key('google'))
    if (combined) {
      const a = JSON.parse(combined)
      if (
        a.owner !== current?.owner ||
        a.app !== 'google' ||
        a.origin !== api ||
        !a.id ||
        !a.label ||
        !a.handle?.startsWith('g1.') ||
        !a.twoWay
      )
        return null
      return { ...a, id: a.id + '-' + app, app }
    }
  }
  const value = await SecureStore.getItemAsync(key(app))
  if (!value) return null
  const saved = JSON.parse(value)
  return saved.owner === current?.owner &&
    saved.origin === api &&
    saved.app === app &&
    saved.id &&
    saved.label &&
    saved.handle
    ? saved
    : null
}
export async function forgetAccount(app: AppKey) {
  if (app === 'slack') return SecureStore.deleteItemAsync(key(app))
  // Delete old per-app credentials first so unlinking cannot restore a previous account.
  for (const k of googleKeys) await SecureStore.deleteItemAsync(key(k))
  await SecureStore.deleteItemAsync(key('google'))
}
export async function connect(app: 'google' | 'slack', signal: AbortSignal) {
  const initial = await student.read()
  if (initial ? !initial.refresh : studentOnly) throw Error('access')
  const verifier = random()
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier)
  const { url, state } = await broker({ op: 'start', app, challenge, twoWay: true, billingSandbox }, signal)
  const expected =
    app === 'slack'
      ? 'https://slack.com/oauth/v2/authorize?'
      : 'https://accounts.google.com/o/oauth2/v2/auth?'
  if (signal.aborted || typeof url !== 'string' || !url.startsWith(expected)) throw Error()
  const result = await openAuthSessionAsync(url, callback)
  if (signal.aborted) return
  if (result.type !== 'success') throw Error('cancelled')
  const receipt = receiptFor(result.url, callback)
  if (!receipt) throw Error('expired')
  const { label, handle, channel, twoWay } = await broker(
    { op: 'claim', app, state, receipt, verifier },
    signal,
  )
  if (signal.aborted || !label || !handle || !twoWay || (app === 'google' && !handle.startsWith('g1.')))
    throw Error()
  const account: Account = { id: random(), handle, label, channel, twoWay }
  const current = await student.read()
  if (signal.aborted || current?.owner !== initial?.owner || (current && !current.refresh))
    throw Error('access')
  await SecureStore.setItemAsync(
    key(app),
    JSON.stringify({ ...account, app, origin: api, owner: current?.owner }),
    {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  )
  // Only retire old grants after the complete replacement was securely stored.
  if (app === 'google') for (const k of googleKeys) await SecureStore.deleteItemAsync(key(k)).catch(() => {})
  return account
}
// This path deliberately has no write operation and cannot accept a draft.
export async function scheduledRead(app: AppKey, id: string, day: string, code: string, signal: AbortSignal) {
  if (!code) throw Error('access')
  const bridge = (input: object, abort: AbortSignal) => broker(input, abort, code)
  let partial = false
  const rows = await readApproved(
    {
      app,
      text: '',
      clock: '',
      day: '',
      minutes: 30,
      lookup: app === 'calendar' ? { day } : app === 'gmail' ? { query: 'in:inbox is:unread' } : {},
    },
    id,
    () => accountFor(app),
    async ({ label, handle, twoWay }) => {
      const res = await bridge({ op: 'refresh', app, label, handle, twoWay }, signal)
      if (!res.access) throw Error('connection')
      return res.access as string
    },
    signal,
    bridge,
    fetch,
    () => {
      partial = true
    },
  )
  return { rows, partial }
}
// The watch worker only has a fixed Gmail read and the already scoped Slack history path.
export async function checkImportant(
  source: Channel,
  id: string,
  since: number,
  code: string,
  signal: AbortSignal,
) {
  const a = await accountFor(source)
  if (!a || a.id !== id || !code || signal.aborted) throw Error('stale')
  if (source === 'slack') {
    const { rows, partial } = await scheduledRead('slack', id, '', code, signal)
    return {
      rows: rows
        .filter((row) => !row.editable && Number(row.id) * 1000 > since)
        .map((row) => ({ id: row.id, at: Math.floor(Number(row.id) * 1000), text: row.text })),
      limited: partial || rows.length >= 15,
    }
  }
  const { access } = await broker(
    { op: 'refresh', app: 'gmail', label: a.label, handle: a.handle, twoWay: a.twoWay },
    signal,
    code,
  )
  if (typeof access !== 'string' || (await accountFor(source))?.id !== id) throw Error('stale')
  return importantMail(since, access, signal)
}
export async function prepareSelected(work: GoogleWork, row: Entry, signal: AbortSignal) {
  const account = await accountFor(row.app)
  if (!account?.twoWay || account.id !== row.accountId || signal.aborted) throw Error('stale')
  const { label, handle } = account
  const { access } = await broker({ op: 'refresh', app: row.app, handle, label, twoWay: true }, signal)
  if (typeof access !== 'string') throw Error('connection')
  const ready = await prepareGoogle(work, row, account, { access, request: fetch, signal })
  if (signal.aborted || (await accountFor(row.app))?.id !== row.accountId) throw Error('stale')
  return ready
}
// Only the final approval handler can call this. Never enqueue an offline write.
export async function executeApproved(
  draft: Draft,
  id: string,
  signal: AbortSignal,
  created?: (id: string) => void,
  capture?: (entry: Entry) => void,
) {
  const controller = new AbortController()
  const stop = () => controller.abort()
  if (signal.aborted) throw Error()
  signal.addEventListener('abort', stop)
  const timer = setTimeout(stop, 26000)
  try {
    const read = async () => {
      await verifyFlow(draft, accountFor, Date.now())
      if (draft.from && (!draft.sourceId || (await accountFor(draft.from))?.id !== draft.sourceId))
        throw Error('stale')
      return accountFor(draft.app)
    }
    const refresh = async ({ handle, label, twoWay }: Account) => {
      const result = await broker({ op: 'refresh', app: draft.app, handle, label, twoWay }, controller.signal)
      if (!result.access) throw Error('connection')
      return result.access as string
    }
    if (draft.lookup) return await readApproved(draft, id, read, refresh, controller.signal, broker)
    if (draft.google) {
      const account = await read()
      if (!account?.twoWay || account.id !== id) throw Error('review')
      return await writeGoogle(
        draft.app,
        draft.google,
        account,
        { access: await refresh(account), signal: controller.signal, request: fetch },
        read,
        created,
        true,
        capture,
      )
    }
    return await submit(draft, id, read, refresh, controller.signal, fetch, broker, true, capture)
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}
