import type { Provider } from './api'

export type Pairing = { code: string; providers: Provider[] }
export const emptyPairing = (): Pairing => ({ code: '', providers: [] })

// Older hosted previews stored the raw code only after the adult confirmed
// live chat and the production Sarvam health check succeeded.
export function readPairing(raw: string | null, origin: string): Pairing {
  if (!raw) return emptyPairing()
  if (origin === 'https://nibloft-api-production.up.railway.app' && /^[A-Za-z0-9_-]{32,128}$/.test(raw))
    return { code: raw, providers: ['Sarvam'] }
  try {
    const value = JSON.parse(raw)
    if (
      value.origin !== origin ||
      typeof value.code !== 'string' ||
      value.code.length > 128 ||
      !Array.isArray(value.providers)
    )
      return emptyPairing()
    return {
      code: value.code,
      providers: value.providers.filter((p: unknown) => p === 'Sarvam' || p === 'OpenAI'),
    }
  } catch {
    return emptyPairing()
  }
}

export function approveProvider(current: Pairing, code: string, provider: Provider): Pairing {
  const previous = current.code === code ? current.providers : []
  return { code, providers: [...new Set([...previous, provider])] }
}

export function liveEligible(ready: boolean, level: number, restricted: boolean) {
  return ready && [5, 6, 7].includes(level) && !restricted
}

export function retryDelay(attempt: number) {
  return Math.min(60000, 3000 * 2 ** attempt)
}
