export type StudentRecord = { owner: string; origin: string; refresh?: string; email?: string }
export type StudentLogin = { owner: string; email: string; access: string; refresh: string; expires: number }
type Store = { read(): Promise<string | null>; write(value: string | null): Promise<void> }
export function studentMarker(id: string) {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) throw Error('account')
  return 'student:' + id
}

// Only a rotating refresh token is persisted. Each request names the account
// it started with, including background jobs and retrying socket connections.
export function createStudentSession(
  origin: string,
  storage: Store,
  refresh: (token: string) => Promise<StudentLogin>,
  logout: (token: string) => Promise<void>,
) {
  let current: StudentLogin | undefined,
    expires = 0
  let pending = Promise.resolve()
  function queue<T>(job: () => Promise<T>) {
    const next = pending.then(job)
    pending = next.then(
      () => {},
      () => {},
    )
    return next
  }
  async function read(): Promise<StudentRecord | null> {
    const raw = await storage.read()
    if (raw === null) return null
    const value = JSON.parse(raw)
    if (value?.origin !== origin || !value.owner) throw Error('account')
    studentMarker(value.owner)
    if (
      Boolean(value.email) !== Boolean(value.refresh) ||
      (value.email && (typeof value.email !== 'string' || typeof value.refresh !== 'string'))
    )
      throw Error('account')
    return value
  }
  async function save(session: StudentLogin, owner?: string) {
    if (owner && owner !== session.owner) throw Error('different')
    const marker = studentMarker(session.owner)
    if (
      typeof session.email !== 'string' ||
      !session.email.trim() ||
      typeof session.refresh !== 'string' ||
      !session.refresh.trim() ||
      typeof session.access !== 'string' ||
      !session.access.trim() ||
      !Number.isFinite(session.expires) ||
      session.expires <= 0
    )
      throw Error('account')
    await storage.write(
      JSON.stringify({ origin, owner: session.owner, email: session.email, refresh: session.refresh }),
    )
    expires = Date.now() + 1000 * (session.expires - 75)
    current = session
    return marker
  }
  async function token(marker: string) {
    const account = await read()
    if (!account?.refresh || studentMarker(account.owner) !== marker) throw Error('access')
    if (current?.owner === account.owner && Date.now() < expires) return current.access
    const fresh = await refresh(account.refresh)
    try {
      await save(fresh, account.owner)
    } catch (error) {
      if (fresh?.owner !== account.owner && fresh?.access) await logout(fresh.access).catch(() => {})
      throw error
    }
    return fresh.access
  }
  return {
    read: () => queue(read),
    accept: (session: StudentLogin) =>
      queue(async () => {
        try {
          return await save(session, (await read())?.owner)
        } catch (error) {
          await logout(session.access).catch(() => {})
          throw error
        }
      }),
    token: (marker: string) => queue(() => token(marker)),
    close: (erase = false) =>
      queue(async () => {
        const saved = await read().catch(async (error) => {
          if (!erase) throw error
          await storage.write(null)
          current = undefined
          expires = 0
          return null
        })
        if (!saved) return
        const access = await token(studentMarker(saved.owner)).catch(() => current?.access)
        await storage.write(erase ? null : JSON.stringify({ origin, owner: saved.owner }))
        current = undefined
        expires = 0
        if (access) await logout(access).catch(() => {})
      }),
  }
}
