import { safeNote } from './callNotes.ts'
import type { MemoryItem } from './recall.ts'

// Public client identifiers only. Credentials are sent only to this project's origin.
export const url = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://muulyatrnmeifsqxclyy.supabase.co'
export const apikey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_gs_YOLd9T9CwFSa6aBydzw_56aBOYMK'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function formatKey(bytes: Uint8Array) {
  if (bytes.length !== 32) throw Error('randomness')
  return Array.from(bytes, (b) => alphabet[b & 31])
    .join('')
    .match(/.{4}/g)!
    .join('-')
}
export function credentials(key: string) {
  const code = key.toUpperCase().replace(/[-\s]/g, '')
  if (code.length !== 32 || [...code].some((c) => !alphabet.includes(c))) throw Error('key')
  // 50 public identifier bits and a separate 110-bit password. No real inbox.
  return { email: code.slice(0, 10).toLowerCase() + '@memory.invalid', password: code.slice(10) }
}
type Session = { access_token: string; refresh_token: string; expires_in: number; user: { id: string } }
type Storage = { read(): Promise<string | null>; write(token: string | null): Promise<void> }
type Row = { at: number; body: string; voice: boolean; reply: string | null; score?: number }
export function decodeNote(row: Row): MemoryItem[] {
  if (
    !Number.isSafeInteger(row?.at) ||
    row.at <= 0 ||
    typeof row.body !== 'string' ||
    !safeNote(row.body) ||
    typeof row.voice !== 'boolean' ||
    (row.reply !== null && (!row.voice || typeof row.reply !== 'string' || !safeNote(row.reply)))
  )
    return []
  return [
    {
      at: row.at,
      text: row.body,
      ...(row.voice ? { call: true as const } : {}),
      ...(row.reply ? { reply: row.reply } : {}),
    },
  ]
}
async function request(
  path: string,
  token = '',
  body?: unknown,
  method = body ? 'POST' : 'GET',
  timeout = 18000,
) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url + path, {
      method,
      signal: controller.signal,
      headers: {
        apikey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!response.ok) throw Error('cloud-' + response.status)
    const raw = await response.text()
    return raw ? JSON.parse(raw) : undefined
  } finally {
    clearTimeout(timer)
  }
}
const auth = '/auth/v1/'
const notes = '/rest/v1/mascot_notes?scope=eq.'
const edge = '/functions/v1/memory'
export function createCloud(storage: Storage) {
  let session: Session | undefined
  let expires = 0
  let tail = Promise.resolve()
  // Serialize token rotation, writes and disconnect. Each queued action is bound to its original account.
  function queue<T>(run: () => Promise<T>) {
    const result = tail.then(run)
    tail = result.then(
      () => {},
      () => {},
    )
    return result
  }
  // One encrypted record makes refresh rotation, key backup and sign-out atomic.
  // Builds before 1.12 stored a bare refresh token and no recoverable key.
  type State = { token?: string; code?: string; off?: boolean; owner?: string }
  async function state(): Promise<State> {
    const raw = await storage.read()
    if (raw === null) return {}
    return raw.startsWith('{') ? JSON.parse(raw) : { token: raw }
  }
  async function exchange(path: string, body: unknown, code?: string) {
    const value: Session = await request(auth + path, '', body)
    if (!value?.access_token || !value.refresh_token || !value.user?.id) throw Error('session')
    await storage.write(
      code ? JSON.stringify({ code, token: value.refresh_token, owner: value.user.id }) : value.refresh_token,
    )
    session = value
    expires = Date.now() + 1000 * (value.expires_in - 60)
    return value
  }
  async function current() {
    if (session && Date.now() < expires) return session
    const { token: refresh_token, code } = await state()
    if (!refresh_token) return
    return exchange('token?grant_type=refresh_token', { refresh_token }, code)
  }
  function notebook(owner: string, scope: string) {
    const path = (voice?: boolean) => notes + scope + (voice === undefined ? '' : '&voice=eq.' + voice)
    if (!owner || !/^[5-7]\.(0|[1-9]|[12][0-9]|3[0-6])\.[0-2]$/.test(scope)) throw Error('scope')
    function run<T>(job: (token: string) => Promise<T>) {
      return queue(async () => {
        const value = await current()
        if (!value || value.user.id !== owner) throw Error('account')
        return job(value.access_token)
      })
    }
    return {
      list: (voice?: boolean) =>
        run(async (token) => {
          const items: MemoryItem[] = []
          let cursor = ''
          for (;;) {
            const rows: Row[] = await request(
              path(voice) + '&select=at,body,reply,voice&order=at.desc&limit=500' + cursor,
              token,
            )
            items.push(...rows.flatMap(decodeNote))
            if (rows.length < 500) return items
            cursor = '&at=lt.' + rows[rows.length - 1].at
          }
        }),
      save: (item: MemoryItem) =>
        run(async (token) => {
          if (!safeNote(item.text) || (item.reply && (!item.call || !safeNote(item.reply))))
            throw Error('unsafe')
          await request(edge, token, {
            op: 'save',
            scope,
            at: item.at,
            text: item.text,
            voice: !!item.call,
            reply: item.reply,
          })
        }),
      search: (text: string, chatOnly = false) =>
        run(async (token) => {
          const rows: Row[] = await request(
            edge,
            token,
            { op: 'search', scope, text, chatOnly },
            'POST',
            chatOnly ? 2400 : 12000,
          )
          return rows
            .filter((row) => !chatOnly || (!row.voice && (row.score ?? 0) >= 0.8))
            .flatMap(decodeNote)
        }),
      remove: (at?: number, voice?: boolean) =>
        run(async (token) => {
          await request(path(voice) + (at === undefined ? '' : '&at=eq.' + at), token, undefined, 'DELETE')
        }),
    }
  }
  return {
    // Restore the local namespace without a network request. Remote operations
    // still validate the Supabase session and owner inside run().
    cachedOwner: () =>
      queue(async () => {
        const saved = await state()
        return saved.token && !saved.off && saved.owner && /^[a-f0-9-]{36}$/i.test(saved.owner)
          ? saved.owner
          : ''
      }),
    automatic: (generate: () => Promise<string>) =>
      queue(async () => {
        const existing = await current()
        if (existing) return existing.user.id
        const saved = await state()
        if (saved.off) return ''
        const code = saved.code ?? (await generate())
        const login = credentials(code)
        // Save before signup. If the first response never arrived, try signing
        // into that exact account before retrying creation with the same key.
        if (saved.code) {
          try {
            return (await exchange('token?grant_type=password', login, code)).user.id
          } catch (error) {
            if (!(error instanceof Error) || error.message !== 'cloud-400') throw error
          }
        } else await storage.write(JSON.stringify({ code }))
        return (await exchange('signup', login, code)).user.id
      }),
    reveal: (owner: string) =>
      queue(async () => {
        const saved = await state()
        if (!owner || !saved.token || (session?.user.id ?? saved.owner) !== owner) return
        return saved.code
      }),
    restore: () => queue(async () => (await current())?.user.id ?? ''),
    connect: (key: string, create: boolean) =>
      queue(async () => {
        if ((await state()).token) throw Error('connected')
        const value = await exchange(create ? 'signup' : 'token?grant_type=password', credentials(key), key)
        return value.user.id
      }),
    // The reset must also work offline. Leave cloud copies and other devices alone.
    forgetDevice: () =>
      queue(async () => {
        session = undefined
        expires = 0
        await storage.write(null)
      }),
    disconnect: () =>
      queue(async () => {
        const old = await current().catch(() => session)
        await storage.write(JSON.stringify({ off: true }))
        session = undefined
        if (old)
          await request(auth + 'logout?scope=local', old.access_token, {}, 'POST', 4000).catch(() => {})
      }),
    notebook,
  }
}
