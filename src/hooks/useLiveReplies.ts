import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { api, hosted, checkProvider, setAccessCode, type Provider } from '../services/api'
import {
  approveProvider,
  emptyPairing,
  readPairing,
  retryDelay,
  type Pairing,
} from '../services/livePreference'

import { pairingKey as key } from '../services/pairingKey'
type Status = 'checking' | 'off' | 'online' | 'retry'
type Connection = { provider: Provider; status: Status }

// Serialize changes so an older approval can never overwrite a later opt-out.
let writing = Promise.resolve()
function save(pair: Pairing) {
  const next = writing.then(() =>
    SecureStore.setItemAsync(key, JSON.stringify({ ...pair, origin: api }), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  )
  writing = next.catch(() => {})
  return next
}
async function restore() {
  await writing
  return readPairing(await SecureStore.getItemAsync(key), api)
}
export async function forgetPairing() {
  await writing
  setAccessCode('')
  await SecureStore.deleteItemAsync(key)
}
export async function savedPreviewCode() {
  return (await restore()).code
}

export function useLiveReplies(eligible: boolean, provider: Provider, onStorageError: () => void) {
  const [state, set] = useState<Connection>()
  const [recovery, restart] = useState(0)
  const cancel = useRef(() => {})
  const pairing = useRef(emptyPairing())
  const report = useRef(onStorageError)
  report.current = onStorageError
  const status = !eligible ? 'off' : state?.provider === provider ? state.status : 'checking'

  function invalidate() {
    cancel.current()
    cancel.current = () => {}
    setAccessCode('')
    pairing.current = emptyPairing()
    set({ provider, status: 'off' })
    void save(pairing.current).catch(() => report.current())
  }

  useEffect(() => {
    setAccessCode('')
    if (!eligible) {
      set(undefined)
      pairing.current = emptyPairing()
      return
    }
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let request: AbortController | undefined
    let attempt = 0
    let subscription: ReturnType<typeof AppState.addEventListener> | undefined
    function stop() {
      stopped = true
      clearTimeout(timer)
      subscription?.remove()
      request?.abort()
    }
    cancel.current = stop
    async function check() {
      if (stopped || request || AppState.currentState === 'background') return
      clearTimeout(timer)
      const controller = new AbortController()
      request = controller
      const timeout = setTimeout(() => controller.abort(), 12000)
      try {
        const { code } = pairing.current
        const ok = await checkProvider(provider, controller.signal, code)
        if (stopped) return
        if (ok && !controller.signal.aborted) {
          subscription?.remove()
          setAccessCode(code)
          set({ provider, status: 'online' })
          return
        }
      } catch (error) {
        if (stopped) return
        if (error instanceof Error && error.message === 'access') return invalidate()
      } finally {
        clearTimeout(timeout)
        request = undefined
      }
      set({ provider, status: 'retry' })
      timer = setTimeout(check, retryDelay(attempt++))
    }
    restore()
      .then((pair) => {
        if (stopped) return
        pairing.current = pair
        if (!pair.providers.includes(provider) || (hosted && !pair.code)) {
          set({ provider, status: 'off' })
          return
        }
        subscription = AppState.addEventListener('change', (next) => {
          if (next === 'active') void check()
        })
        void check()
      })
      .catch(() => {
        if (stopped) return
        set({ provider, status: 'off' })
        report.current()
      })
    return () => {
      cancel.current = () => {}
      stop()
      setAccessCode('')
    }
  }, [eligible, provider, recovery])

  async function enableLive(code: string) {
    if (!eligible || (hosted && !code)) return false
    const current = cancel.current
    const pair = approveProvider(pairing.current, code, provider)
    await save(pair)
    if (current !== cancel.current) return false
    current()
    pairing.current = pair
    setAccessCode(code)
    set({ provider, status: 'online' })
    return true
  }

  async function disableLive() {
    cancel.current()
    cancel.current = () => {}
    setAccessCode('')
    set({ provider, status: 'off' })
    pairing.current = { code: pairing.current.code, providers: [] }
    try {
      await save(pairing.current)
    } catch {
      report.current()
    }
  }
  function disconnected(accessDenied: boolean) {
    if (accessDenied) return invalidate()
    setAccessCode('')
    set({ provider, status: 'retry' })
    restart((n) => n + 1)
  }
  return {
    live: status === 'online',
    liveEnabled: status === 'online' || status === 'retry',
    connecting: status === 'checking',
    reconnecting: status === 'retry',
    retryLive: () => {
      if (status === 'retry') {
        set({ provider, status: 'checking' })
        restart((n) => n + 1)
      }
    },
    enableLive,
    disableLive,
    disconnected,
  }
}
