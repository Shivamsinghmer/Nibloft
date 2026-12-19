import { boundedReply } from './recovery.ts'
import {
  containsSecret,
  unsafeInstruction,
  unsafeReply,
  underageDisclosure,
  privateNote,
} from '../../supabase/functions/_shared/guardrails.ts'
export const api = (
  process.env.EXPO_PUBLIC_NIBLOFT_API ||
  (typeof __DEV__ !== 'undefined' && __DEV__
    ? 'http://127.0.0.1:8295'
    : 'https://nibloft-api-production.up.railway.app')
).replace(/\/$/, '')
export const hosted = api.startsWith('https://')
let credential = ''
export function setAccessCode(code: string) {
  credential = code
}
let getStudentToken: ((marker: string) => Promise<string>) | undefined
export function registerStudentToken(resolve: (marker: string) => Promise<string>) {
  getStudentToken = resolve
}
async function headers(code = credential): Promise<Record<string, string>> {
  if (!hosted) return { Origin: api }
  if (process.env.EXPO_PUBLIC_STUDENT_ONLY !== '0' && !code.startsWith('student:')) throw Error('access')
  if (code.startsWith('student:')) code = (await getStudentToken?.(code)) ?? ''
  if (!code) throw Error('access')
  return { Authorization: 'Bearer ' + code }
}
export type Provider = 'Sarvam' | 'OpenAI'
export function voiceChoice(prefs: {
  who: number
  level: number
  studio?: boolean
  lumi?: boolean
  dash?: boolean
}) {
  const companion =
    prefs.who === 0 && prefs.dash
      ? ('dash' as const)
      : prefs.who === 2 && prefs.lumi
        ? ('lumi' as const)
        : undefined
  return {
    ...(prefs.studio && prefs.level >= 5 ? { studio: true } : {}),
    ...(companion ? { companion } : {}),
  }
}
export type Identity = {
  studio?: boolean
  companion?: 'lumi' | 'dash'
  session?: string
  level: number
  who: number
  language: string
}
export async function liveSocket(identity: Identity) {
  if (!hosted || ![5, 6, 7].includes(identity.level)) throw Error('disabled')
  const url =
    api.replace(/^https:/, 'wss:') +
    '/live?level=' +
    identity.level +
    '&lang=' +
    encodeURIComponent(identity.language)
  // React Native supports handshake headers beyond the DOM constructor.
  const NativeSocket = WebSocket as unknown as new (
    url: string,
    protocols: string[],
    options: { headers: Record<string, string> },
  ) => WebSocket
  return new NativeSocket(url, [], { headers: await headers() })
}
export function providerFor(international: boolean): Provider {
  return international && process.env.EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER === 'openai' ? 'OpenAI' : 'Sarvam'
}

// Never send an earlier local conversation as part of the connection check.
export async function checkProvider(provider: Provider, signal: AbortSignal, code?: string) {
  const res = await fetch(api + '/health', { signal, headers: await headers(code), redirect: 'error' })
  if (res.status === 401 || res.status === 403) throw Error('access')
  if (!res.ok) throw Error('connection')
  const health = await res.json()
  if (health.service !== 'nibloft') throw Error('connection')
  return provider === 'Sarvam' ? health.regional === true : health.international === true
}

async function post(path: string, identity: Identity, body: object, signal: AbortSignal, transport = fetch) {
  if (![5, 6, 7].includes(identity.level)) throw Error('disabled')
  const data = body as Record<string, unknown>
  const texts = [data.text, ...(Array.isArray(data.history) ? data.history : [])]
  if (
    texts.some(
      (v) => typeof v === 'string' && (containsSecret(v) || unsafeInstruction(v) || underageDisclosure(v)),
    ) ||
    (Array.isArray(data.memories) && data.memories.some((v) => typeof v !== 'string' || privateNote(v)))
  )
    throw Error('guardrail')
  const { session, ...details } = identity
  const response = await transport(api + path, {
    method: 'POST',
    redirect: 'error',
    headers: {
      ...(await headers()),
      ...(session ? { 'X-Nibloft-Call': session } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...details, ...body }),
    signal,
  }).catch(() => {
    throw Error('connection')
  })
  if (response.status === 401) throw Error('access')
  if (response.status === 402) throw Error('credits')
  if (response.status >= 500 || response.status === 408) throw Error('connection')
  if (!response.ok) throw Error('response')
  return response
}
export async function connectionRequest(body: object, signal: AbortSignal, code?: string) {
  if (!hosted) throw Error('unconfigured')
  const response = await fetch(api + '/connect', {
    method: 'POST',
    headers: { ...(await headers(code)), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
    redirect: 'error',
  })
  if (response.status === 503 || response.status === 404) throw Error('unconfigured')
  if (response.status === 401) throw Error('access')
  if (response.status === 403 && 'op' in body && body.op === 'claim') throw Error('expired')
  if (!response.ok) throw Error('connection')
  return response.json()
}
export async function agentAvailable(who: number, signal: AbortSignal) {
  const response = await fetch(api + '/health', { signal, headers: await headers(), redirect: 'error' })
  if (!response.ok) return false
  const health = await response.json()
  return health.service === 'nibloft' && health.agents?.[who] === true
}
export async function agentSession(identity: Identity, signal: AbortSignal) {
  const response = await post('/agent-session', identity, { provider: 'Sarvam' }, signal)
  const { url, language } = await response.json()
  if (
    typeof url !== 'string' ||
    !url.startsWith('wss://apps.sarvam.ai/') ||
    !['English', 'Hindi'].includes(language)
  )
    throw Error('agent')
  return { url: url as string, language: language as string }
}
export async function suggestApps(
  identity: Identity,
  text: string,
  appPlan: string[],
  signal: AbortSignal,
  provider: Provider,
) {
  return boundedReply(signal, async (signal) => {
    const response = await post(
      '/chat',
      identity,
      { text, mode: 'think', appPlan, history: [], provider },
      signal,
    )
    const { reply } = await response.json()
    if (typeof reply !== 'string' || signal.aborted) throw Error('plan')
    return reply as string
  })
}
export async function draftStep(
  identity: Identity,
  text: string,
  history: string[],
  signal: AbortSignal,
  provider: Provider = 'Sarvam',
) {
  return boundedReply(signal, async (signal) => {
    const response = await post(
      '/chat',
      identity,
      { text, mode: 'think', draft: true, provider, history: history.slice(-10) },
      signal,
    )
    const { reply } = await response.json()
    if (typeof reply !== 'string' || !reply.trim() || unsafeReply(reply)) throw Error('draft')
    return reply.trim().slice(0, 3000) as string
  })
}
export async function photoReply(
  identity: Identity,
  text: string,
  image: string,
  companion: 'lumi' | 'dash' | undefined,
  signal: AbortSignal,
) {
  const r = await post(
    '/photo',
    identity,
    { text, image, history: [], ...(companion ? { companion } : {}) },
    signal,
  )
  const result = await r.json()
  if (typeof result.reply !== 'string' || !result.reply.trim() || unsafeReply(result.reply))
    throw Error('guardrail')
  return result.reply.trim() as string
}
export async function agentReply(
  identity: Identity,
  text: string,
  history: string[],
  listen: boolean,
  provider: Provider,
  signal: AbortSignal,
  localTime: string,
  plan: boolean,
  memories: string[] = [],
  companion?: 'lumi' | 'dash',
): Promise<{ reply?: string; action?: unknown }> {
  const response = await post(
    '/chat',
    identity,
    {
      text,
      history: history.slice(-10),
      ...(companion ? { companion } : {}),
      mode: listen ? 'listen' : 'auto',
      provider,
      ...(listen ? {} : { localTime, plan }),
      ...(!listen && memories.length ? { memories: memories.slice(0, 2) } : {}),
    },
    signal,
  )
  return response.json()
}
export async function callStream(
  identity: Identity,
  text: string,
  history: string[],
  memories: string[],
  signal: AbortSignal,
  transport: typeof fetch,
) {
  return post(
    '/chat',
    identity,
    {
      text,
      history: history.slice(-10),
      memories: memories.slice(0, 2),
      provider: 'Sarvam',
      mode: 'auto',
      call: true,
      stream: true,
    },
    signal,
    transport,
  )
}
export async function ask(
  identity: Identity,
  text: string,
  history: string[],
  listen: boolean,
  provider: Provider,
  signal: AbortSignal,
  memories: string[] = [],
  call = false,
) {
  const res = await post(
    '/chat',
    identity,
    {
      text,
      provider,
      ...(call ? { call } : {}),
      history: history.slice(-10),
      mode: listen ? 'listen' : 'auto',
      ...(!listen && memories.length ? { memories: memories.slice(0, 2) } : {}),
    },
    signal,
  )
  const data = await res.json()
  if (typeof data.reply !== 'string' || !data.reply.trim() || unsafeReply(data.reply)) throw Error('reply')
  return data.reply.trim() as string
}
export async function synthesize(identity: Identity, text: string, provider: Provider, signal: AbortSignal) {
  const response = await post('/speak', identity, { text, provider }, signal)
  if (!response.headers.get('content-type')?.startsWith('audio/pcm')) throw Error('audio')
  return {
    pcm: await response.arrayBuffer(),
    rate: Number(response.headers.get('x-audio-rate')),
    studio: response.headers.get('x-nibloft-voice') === 'studio',
  }
}
export async function transcribe(
  identity: Identity,
  recording: ArrayBuffer,
  signal: AbortSignal,
  wave = false,
) {
  if (![5, 6, 7].includes(identity.level) || recording.byteLength > 1500000) throw Error('disabled')
  const res = await fetch(
    api + '/transcribe?level=' + identity.level + '&language=' + encodeURIComponent(identity.language),
    {
      method: 'POST',
      headers: {
        'Content-Type': wave ? 'audio/wav' : 'audio/mp4',
        ...(identity.session ? { 'X-Nibloft-Call': identity.session } : {}),
        ...(await headers()),
      },
      redirect: 'error',
      body: recording,
      signal,
    },
  )
  if (res.status === 402) throw Error('credits')
  if (!res.ok) throw Error('transcribe')
  const { transcript } = await res.json()
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > 700)
    throw Error('transcript')
  return transcript.trim() as string
}
