import { useEffect, useRef, useState } from 'react'
import * as SecureStore from 'expo-secure-store'
import { deviceOnly, readLocations, type StorageKind } from '../services/memoryStorage'

export function useMemoryLocations(owner: string, failed: () => void) {
  const [value, set] = useState({ owner: '', locations: deviceOnly })
  const [saving, wait] = useState(false)
  const lock = useRef(false)
  const key = 'nibloft.locations.v1.' + owner
  const ready = !owner || owner === value.owner
  const locations = ready && owner ? value.locations : deviceOnly
  useEffect(() => {
    let active = true
    if (!owner) {
      set({ owner: '', locations: deviceOnly })
      return
    }
    SecureStore.getItemAsync(key)
      .then((raw) => {
        if (active) set({ owner, locations: readLocations(raw) })
      })
      .catch(() => {
        if (active) failed()
      })
    return () => {
      active = false
    }
  }, [owner])
  async function toggle(kind: StorageKind) {
    if (!owner || !ready || lock.current) return
    lock.current = true
    wait(true)
    const next = { ...locations, [kind]: !locations[kind] }
    try {
      await SecureStore.setItemAsync(key, JSON.stringify(next), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      })
      set((old) => (old.owner === owner ? { owner, locations: next } : old))
    } catch {
      failed()
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { locations, ready, saving, toggle }
}
