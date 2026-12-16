import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { openAuthSessionAsync } from 'expo-web-browser'
import { api, connectionRequest } from './api'
import { readApproved, submit, type Account, type AppKey, type Draft } from './connected'
const key = (app: AppKey) => 'nibloft.connected.v1.' + app
const random = () => Crypto.randomUUID().replace(/-/g, '') + Crypto.randomUUID().replace(/-/g, '')
const callback = 'nibloft://connect'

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
  const value = await SecureStore.getItemAsync(key(app))
  if (!value) return null
  const saved = JSON.parse(value)
  return saved.origin === api && saved.app === app && saved.id && saved.label && saved.handle ? saved : null
}
export const forgetAccount = (app: AppKey) => SecureStore.deleteItemAsync(key(app))
export async function connect(app: AppKey, signal: AbortSignal) {
  const verifier = random()
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier)
  const { url, state } = await broker({ op: 'start', app, challenge, twoWay: app === 'slack' }, signal)
  const expected =
    app === 'slack'
      ? 'https://slack.com/oauth/v2/authorize?'
      : 'https://accounts.google.com/o/oauth2/v2/auth?'
  if (signal.aborted || typeof url !== 'string' || !url.startsWith(expected)) throw Error()
  const result = await openAuthSessionAsync(url, callback)
  if (result.type !== 'success' || signal.aborted) return
  const receipt = /^nibloft:\/\/connect\?receipt=([a-f0-9]{64})$/.exec(result.url)?.[1]
  if (!receipt) throw Error()
  const { label, handle, channel, twoWay } = await broker(
    { op: 'claim', app, state, receipt, verifier },
    signal,
  )
  if (signal.aborted || !label || !handle) throw Error()
  const account: Account = { id: random(), handle, label, channel, twoWay }
  await SecureStore.setItemAsync(key(app), JSON.stringify({ ...account, app, origin: api }), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  })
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
    async ({ label, handle }) => {
      const res = await bridge({ op: 'refresh', app, label, handle }, signal)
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
// Only the final approval handler can call this. Never enqueue an offline write.
export async function executeApproved(draft: Draft, id: string, signal: AbortSignal) {
  const controller = new AbortController()
  const stop = () => controller.abort()
  if (signal.aborted) throw Error()
  signal.addEventListener('abort', stop)
  const timer = setTimeout(stop, 26000)
  try {
    const read = async () => {
      if (draft.from && (!draft.sourceId || (await accountFor(draft.from))?.id !== draft.sourceId))
        throw Error('stale')
      return accountFor(draft.app)
    }
    const refresh = async ({ handle, label }: Account) => {
      const result = await broker({ op: 'refresh', app: draft.app, handle, label }, controller.signal)
      if (!result.access) throw Error('connection')
      return result.access as string
    }
    if (draft.lookup) return await readApproved(draft, id, read, refresh, controller.signal, broker)
    return await submit(draft, id, read, refresh, controller.signal, fetch, broker)
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}
