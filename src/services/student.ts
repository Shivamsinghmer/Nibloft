import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { openAuthSessionAsync } from 'expo-web-browser'
import { api, hosted, registerStudentToken } from './api'
import { url, apikey } from './cloud'
import { createStudentSession, type StudentLogin, studentMarker } from './studentSession'
import { pairingKey } from './pairingKey'
import { billingSandbox, googlePlay, receiptFor, scheme } from './buildChannel'
import { readPairing, emptyPairing } from './livePreference'

// Direct release builds must not silently lose Google sign-in when a shell
// lacks EAS variables. Shared codes are an explicit migration opt-in.
export const studentOnly = hosted && process.env.EXPO_PUBLIC_STUDENT_ONLY !== '0'
export const studentLogin = hosted && (studentOnly || process.env.EXPO_PUBLIC_STUDENT_LOGIN !== '0')

const key = 'nibloft.student.v1'
const callback = scheme + '://signin'
async function post(endpoint: string, data: object, headers: Record<string, string> = {}) {
  const job = new AbortController()
  const timer = setTimeout(() => job.abort(), 15000)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      signal: job.signal,
      body: JSON.stringify(data),
      redirect: 'error',
      credentials: 'omit',
    })
    if (!response.ok)
      throw Error(
        response.status === 403
          ? 'restricted'
          : response.status === 401 || response.status === 400
            ? 'access'
            : response.status === 429
              ? 'busy'
              : 'offline',
      )
    if (response.status === 204) return
    return response.json()
  } finally {
    clearTimeout(timer)
  }
}
export const student = createStudentSession(
  api,
  {
    read: () => SecureStore.getItemAsync(key),
    write: (value) =>
      value === null
        ? SecureStore.deleteItemAsync(key)
        : SecureStore.setItemAsync(key, value, {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          }),
  },
  async (refresh_token) => {
    const s = await post(url + '/auth/v1/token?grant_type=refresh_token', { refresh_token }, { apikey })
    return {
      owner: s.user.id,
      email: s.user.email,
      access: s.access_token,
      refresh: s.refresh_token,
      expires: s.expires_in,
    }
  },
  async (token) => {
    await post(url + '/auth/v1/logout?scope=local', {}, { apikey, Authorization: 'Bearer ' + token })
  },
)
registerStudentToken(student.token)

// The foreground and both background readers must agree on the owner.
export async function approvedPairing() {
  const account = await student.read()
  const pair = readPairing(await SecureStore.getItemAsync(pairingKey), api)
  if (account) return account.refresh && studentMarker(account.owner) === pair.code ? pair : emptyPairing()
  return studentOnly || pair.code.startsWith('student:') ? emptyPairing() : pair
}

export async function subscriptionStatus(owner: string) {
  if (!studentOnly) throw Error('unavailable')
  const token = await student.token(studentMarker(owner))
  const channel = billingSandbox ? 'test' : googlePlay ? 'play' : 'balance'
  return post(api + '/billing/' + channel, {}, { Authorization: 'Bearer ' + token })
}

export async function readTestCredits(owner: string) {
  const token = await student.token(studentMarker(owner))
  const result = await post(
    url + '/rest/v1/rpc/student_test_credits',
    { operation: 'balance' },
    { apikey, Authorization: 'Bearer ' + token },
  )
  const { tier, daily, remaining } = result
  if (
    result.status !== 'ok' ||
    result.simulation !== true ||
    !['paid', 'free'].includes(tier) ||
    !Number.isSafeInteger(daily) ||
    daily < 1 ||
    !Number.isSafeInteger(remaining) ||
    remaining < 0 ||
    remaining > daily
  )
    throw Error('credits')
  return {
    tier: tier as 'paid' | 'free',
    daily: daily as number,
    remaining: remaining as number,
    ...(Number.isSafeInteger(result.trial)
      ? {
          voice: { limit: 120, remaining: Math.max(0, 120 - result.trial) },
          media: { limit: 0, remaining: 0 },
        }
      : {}),
  }
}

export async function submitStudentRequest(owner: string, excerpt?: string) {
  const token = await student.token(studentMarker(owner))
  const result = await post(
    url + '/rest/v1/rpc/student_request',
    excerpt === undefined ? { kind: 'deletion' } : { kind: 'report', excerpt },
    { apikey, Authorization: 'Bearer ' + token },
  )
  if (result?.status !== 'received') throw Error(result?.status === 'limited' ? 'busy' : 'access')
}

export async function googleStudent() {
  // A build that pauses new enrolment must still unlock existing owners.
  if (!hosted || (!studentLogin && !(await student.read()))) throw Error('offline')
  const verifier = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, '')
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier)
  const start = await post(api + '/student', { app: 'google', op: 'start', challenge, billingSandbox })
  if (
    !/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/.test(start.url) ||
    !/^[a-f0-9]{64}$/.test(start.state)
  )
    throw Error('login')
  const result = await openAuthSessionAsync(start.url, callback)
  if (result.type !== 'success') throw Error('cancelled')
  const receipt = receiptFor(result.url, callback)
  if (!receipt) throw Error('expired')
  const session: StudentLogin = await post(api + '/student', {
    op: 'claim',
    app: 'google',
    receipt,
    verifier,
    state: start.state,
  })
  return student.accept(session)
}
