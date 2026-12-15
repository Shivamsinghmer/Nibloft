// Supabase Edge Runtime. Keep the caller's JWT on every PostgREST operation.
const url = Deno.env.get('SUPABASE_URL')!
const apikey = Deno.env.get('SUPABASE_ANON_KEY')!
const result = (status: number, value: unknown = {}) =>
  Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
const valid = (s: unknown): s is string =>
  typeof s === 'string' && s.trim().length >= 2 && s.length <= 180 && !/[\r\n\x00]/.test(s)
let model: Supabase.ai.Session | undefined

Deno.serve(async (request) => {
  if (request.method !== 'POST') return result(405)
  const authorization = request.headers.get('authorization') ?? ''
  if (!/^Bearer [^ ]+$/i.test(authorization)) return result(401)
  const headers = { authorization, apikey, 'content-type': 'application/json' }
  try {
    const user = await fetch(url + '/auth/v1/user', { headers })
    if (!user.ok) return result(401)
    const identity = await user.json()
    if (!identity.id || identity.is_anonymous || identity.role !== 'authenticated') return result(403)
    if (Number(request.headers.get('content-length')) > 4096) return result(413)
    const data = await request.json().catch(() => null)
    if (
      !data ||
      typeof data.scope !== 'string' ||
      !/^[5-7]\.(0|[1-9]|[12][0-9]|3[0-6])\.[0-2]$/.test(data.scope)
    )
      return result(400)
    const { op, scope, text, at, reply, voice } = data
    const save = op === 'save'
    if ((!save && op !== 'search') || !valid(text)) return result(400)
    if (
      save &&
      (!Number.isSafeInteger(at) ||
        at <= 0 ||
        at > Date.now() + 86400000 ||
        typeof voice !== 'boolean' ||
        (reply !== undefined && (!voice || !valid(reply))))
    )
      return result(400)
    model ??= new Supabase.ai.Session('gte-small')
    const vector = Array.from(
      await model.run(save && reply ? text + '\n' + reply : text, {
        mean_pool: true,
        normalize: true,
      }),
    )
    if (vector.length !== 384 || !vector.every(Number.isFinite)) return result(503)
    const path = save ? 'mascot_notes' : 'rpc/recall_notes'
    const payload = save
      ? { scope, at, body: text, voice, reply, embedding: vector }
      : { notebook: scope, query_vector: vector, chat_only: data.chatOnly === true }
    const response = await fetch(url + '/rest/v1/' + path, {
      method: 'POST',
      headers: save ? { ...headers, Prefer: 'resolution=ignore-duplicates,return=minimal' } : headers,
      body: JSON.stringify(payload),
    })
    if (!response.ok) return result(response.status)
    return result(200, save ? {} : await response.json())
  } catch {
    return result(503)
  }
})
