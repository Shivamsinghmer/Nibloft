import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { localDay } from '../services/activities'

// A write is queued before a later screen can reload the same notebook.
let writes = Promise.resolve()
// Keep the latest unsaved revision available if a write fails and the tab changes.
const pending = new Map<string, { data: unknown }>()
export async function drainActivity() {
  pending.clear()
  await writes
}
export function useActivity<T>(key: string, initial: T) {
  const [record, set] = useState<{ key: string; data: T }>()
  const [reload, load] = useState(0)
  const [failed, fail] = useState(false)
  const [saving, wait] = useState(false)
  useEffect(() => {
    let active = true
    fail(false)
    void writes
      .then(async () => {
        const unsaved = pending.get(key)
        const raw = unsaved ? null : await AsyncStorage.getItem(key)
        if (!active) return
        set({ key, data: unsaved ? (unsaved.data as T) : raw ? JSON.parse(raw) : initial })
        fail(!!unsaved)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [key, reload])
  const ready = record?.key === key
  function save(data: T) {
    if (!ready) return
    const revision = { data }
    pending.set(key, revision)
    set({ key, data })
    wait(true)
    fail(false)
    writes = writes.then(async () => {
      if (pending.get(key) !== revision) return
      try {
        await AsyncStorage.setItem(key, JSON.stringify(data))
        if (pending.get(key) === revision) pending.delete(key)
      } catch {
        if (pending.get(key) === revision) fail(true)
      } finally {
        if (!pending.has(key) || pending.get(key) === revision) wait(false)
      }
    })
  }
  function retry() {
    if (ready) save(record.data)
    else load((n) => n + 1)
  }
  return { data: ready ? record.data : initial, ready, save, saving, failed, retry }
}
export function useLocalDay() {
  const [day, set] = useState(() => localDay(new Date()))
  useEffect(() => {
    const tick = () => set(localDay(new Date()))
    const sub = AppState.addEventListener('change', tick)
    const timer = setInterval(tick, 30000)
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [])
  return day
}
