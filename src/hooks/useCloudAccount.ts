import { useEffect, useMemo, useState } from 'react'
import * as SecureStore from 'expo-secure-store'
import { createCloud } from '../services/cloud'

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

export function useCloudAccount(scope: string) {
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
      .restore()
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
  }, [enabled, retry])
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
  return { account, notebook, blocked, busy, change, retry: () => again((n) => n + 1) }
}
