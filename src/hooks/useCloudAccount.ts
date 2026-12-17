import { useEffect, useMemo, useState } from 'react'
import * as SecureStore from 'expo-secure-store'
import { AppState } from 'react-native'
import { getRandomBytesAsync } from 'expo-crypto'
import { createCloud, formatKey } from '../services/cloud'

const key = 'nibloft.cloud.session.v1'
const client = createCloud({
  read: () => SecureStore.getItemAsync(key),
  write: (token) =>
    token
      ? SecureStore.setItemAsync(key, token, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        })
      : SecureStore.deleteItemAsync(key),
})

export const forgetDeviceSession = client.forgetDevice
export const currentOwner = client.cachedOwner
export function useCloudAccount(scope: string, deviceFirst = false) {
  const [owner, setOwner] = useState('')
  const [busy, setBusy] = useState(true)
  const [blocked, block] = useState(false)
  const [retry, again] = useState(0)
  const enabled = !!scope
  useEffect(() => {
    let active = true
    if (!enabled) {
      setOwner('')
      setBusy(true)
      return
    }
    setBusy(true)
    client
      .cachedOwner()
      // Fresh installs can finish setup offline. A linked account still restores by owner.
      .then((id) =>
        id || deviceFirst ? id : client.automatic(async () => formatKey(await getRandomBytesAsync(32))),
      )
      .then((id) => {
        if (active) {
          setOwner(id)
          block(false)
        }
      })
      .catch(() => {
        if (active) block(true)
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [enabled, retry, deviceFirst])
  useEffect(() => {
    if (!enabled || !blocked || busy) return
    const wake = () => again((n) => n + 1)
    const timer = setTimeout(() => {
      if (AppState.currentState === 'active') wake()
    }, 60000)
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') wake()
    })
    return () => {
      clearTimeout(timer)
      listener.remove()
    }
  }, [enabled, blocked, busy])
  const account = enabled && !blocked ? owner : ''
  const notebook = useMemo(
    () => (account ? client.notebook(account, scope.split('.').slice(-3).join('.')) : undefined),
    [account, scope],
  )
  async function change(code?: string, create = false) {
    if (busy) return false
    setBusy(true)
    try {
      if (code) setOwner(await client.connect(code, create))
      else {
        await client.disconnect()
        setOwner('')
      }
      block(false)
      return true
    } catch {
      return false
    } finally {
      setBusy(false)
    }
  }
  return {
    account,
    reveal: () => client.reveal(account),
    notebook,
    blocked,
    busy,
    change,
    retry: () => again((n) => n + 1),
  }
}
