import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { emptyBook, readBook, prune, type Book } from '../services/recall'

// A queued write must complete before a fast profile switch reads the same book.
let pending = Promise.resolve()
export const drainBooks = () => pending
export function useStoredBook(key: string, cloud: boolean, failed: () => void) {
  const [snapshot, show] = useState({ key: '', book: emptyBook })
  const current = useRef(snapshot)
  function apply(scope: string, book: Book) {
    current.current = { key: scope, book }
    show(current.current)
  }
  function update(change: (book: Book) => Book) {
    if (!key || current.current.key !== key) return
    const next = prune(change(current.current.book), Date.now())
    apply(key, next)
    pending = pending
      .then(async () => {
        if (!cloud && !next.calls && !next.auto && !next.entries.length && !next.prompts)
          await SecureStore.deleteItemAsync(key)
        else
          await SecureStore.setItemAsync(key, JSON.stringify(next), {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          })
      })
      .catch(() => {
        if (current.current.book === next) apply('', emptyBook)
        failed()
      })
  }
  useEffect(() => {
    let alive = true
    apply('', emptyBook)
    if (!key) return
    pending = pending
      .then(async () => {
        const raw = await SecureStore.getItemAsync(key)
        if (!alive) return
        const value = readBook(raw, Date.now(), cloud)
        apply(key, value)
        if (raw && JSON.stringify(value) !== raw) update(() => value)
      })
      .catch(() => {
        if (alive) failed()
      })
    return () => {
      alive = false
      current.current = { key: '', book: emptyBook }
    }
  }, [key])
  const ready = !!key && snapshot.key === key
  useEffect(() => {
    if (!ready) return
    function tick() {
      const before = current.current.book
      if (prune(before, Date.now()).entries.length !== before.entries.length) update((v) => v)
    }
    const timer = setInterval(tick, 60000)
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick()
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [ready, key])
  return { ready, current, book: ready ? snapshot.book : emptyBook, update }
}
