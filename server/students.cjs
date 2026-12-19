'use strict'
const { timingSafeEqual } = require('node:crypto')

// A project-scoped publishable key is sufficient. PostgREST verifies the JWT
// before the database checks the live session, Google identity and invitation.
function studentAccess(request, env, preview) {
  const url = env.STUDENT_SUPABASE_URL || ''
  const apikey = env.STUDENT_SUPABASE_PUBLISHABLE_KEY
  const enabled = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !!apikey
  const legacy = preview && env.STUDENT_ONLY !== '1' && Buffer.from('Bearer ' + preview)
  if (
    env.STUDENT_ONLY === '1' &&
    (preview === null ||
      !enabled ||
      !env.GOOGLE_CLIENT_ID ||
      !env.GOOGLE_CLIENT_SECRET ||
      !env.CONNECT_ORIGIN)
  )
    throw Error('Student authentication is not configured')
  async function post(path, body, token) {
    return request(url + path, {
      method: 'POST',
      headers: {
        apikey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
      body: JSON.stringify(body),
    })
  }
  // Bound the number of database requests even before a token is trusted.
  let verifying = 0
  async function verify(header, operation = 'request') {
    const auth = Buffer.from(header || '')
    if (legacy && auth.length === legacy.length && timingSafeEqual(auth, legacy))
      return { status: 200, owner: '' }
    if (!enabled || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(header || '') || header.length > 8192)
      return { status: 401 }
    if (verifying >= 12) return { status: 429 }
    verifying++
    try {
      const response = await post('/rest/v1/rpc/student_access', { operation }, header.slice(7))
      if (!response.ok) return { status: response.status === 401 ? 401 : 503 }
      const data = await response.json()
      if (data.status === 'limited') return { status: 429 }
      if (data.status === 'restricted') return { status: 403 }
      if (data.status !== 'ok' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(data.owner))
        return { status: 401 }
      return { status: 200, owner: data.owner }
    } catch {
      return { status: 503 }
    } finally {
      verifying--
    }
  }
  async function login(idToken, nonce, end, accessToken) {
    if (!enabled || !idToken || !nonce) return end(503, {})
    const res = await post('/auth/v1/token?grant_type=id_token', {
      provider: 'google',
      id_token: idToken,
      access_token: accessToken,
      nonce,
    })
    if (!res.ok) return end(502, { error: 'login' })
    const session = await res.json()
    const { status, owner } = await verify('Bearer ' + session.access_token, 'login')
    if (status !== 200 || !owner || owner !== session.user?.id || !session.refresh_token) {
      await post('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {})
      return end(status === 200 ? 403 : status, { error: 'enrolment' })
    }
    return end(200, {
      owner,
      email: session.user.email,
      access: session.access_token,
      refresh: session.refresh_token,
      expires: session.expires_in,
    })
  }
  // Non-billable test telemetry. Scope is derived by PostgreSQL from the
  // authenticated JWT. No content or caller-supplied account ID is recorded.
  async function record(header, operation) {
    if (!enabled || env.STUDENT_TEST_CREDITS !== '1' || !['chat', 'call'].includes(operation)) return
    try {
      const response = await post('/rest/v1/rpc/student_test_credits', { operation }, header.slice(7))
      if (!response.ok || (await response.json()).status !== 'ok') throw Error()
    } catch {
      console.warn('Student test usage unavailable')
    }
  }
  async function balance(header) {
    const response = await post(
      '/rest/v1/rpc/student_test_credits',
      { operation: 'balance' },
      header.slice(7),
    )
    if (!response.ok) throw Error('Balance unavailable')
    return response.json()
  }
  return { enabled, verify, login, record, balance }
}
module.exports = { studentAccess }
