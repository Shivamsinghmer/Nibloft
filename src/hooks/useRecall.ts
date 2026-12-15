import { storeCall, type CallNote } from '../services/callNotes'
import { useState, useEffect, useRef } from 'react'
import { Alert, AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import type { Preferences } from '../model'
import { bookKey, readBook, emptyBook, prune, remember, checkIn, type Book } from '../services/recall'

// Serialize saves and reads across profile switches, including a fast switch back.
let pending = Promise.resolve()
export function useRecall(prefs: Preferences, t: (s: string) => string) {
  const key = bookKey(prefs)
  const [snapshot, show] = useState({ key: '', book: emptyBook })
  const current = useRef(snapshot)
  const [focus, setFocus] = useState<number>()
  const [once, permit] = useState(false)
  function select(at?: number, allowOnce = false) {
    setFocus(at)
    permit(!!at && allowOnce)
  }
  const [sharing, share] = useState(false)
  const [now, clock] = useState(Date.now)
  const ready = !!key && snapshot.key === key
  const book = ready ? snapshot.book : emptyBook
  function apply(scope: string, next: Book) {
    current.current = { key: scope, book: next }
    show(current.current)
  }
  function failed() {
    Alert.alert(t('Could not save changes.'))
  }
  useEffect(() => {
    let alive = true
    select(undefined)
    share(false)
    apply('', emptyBook)
    if (!key) return
    pending = pending
      .then(async () => {
        const raw = await SecureStore.getItemAsync(key)
        if (!alive) return
        const value = readBook(raw, Date.now())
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
  function update(change: (book: Book) => Book) {
    if (!key || current.current.key !== key) return
    const next = prune(change(current.current.book), Date.now())
    apply(key, next)
    pending = pending
      .then(async () => {
        if (!next.calls && !next.auto && !next.entries.length && !next.prompts)
          await SecureStore.deleteItemAsync(key)
        else await SecureStore.setItemAsync(key, JSON.stringify(next))
      })
      .catch(() => {
        if (current.current.book === next) {
          apply('', emptyBook)
          share(false)
          select(undefined)
        }
        failed()
      })
  }
  useEffect(() => {
    if (!ready) return
    function tick() {
      const time = Date.now()
      clock(time)
      if (prune(current.current.book, time).entries.length !== current.current.book.entries.length)
        update((v) => v)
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
  function keep(text: string) {
    const at = Date.now()
    clock(at)
    update((v) => remember(v, text, at))
  }
  function keepCall(note: CallNote) {
    if (!ready || current.current.key !== key) return
    const at = Date.now()
    const next = storeCall(current.current.book, note, at)
    if (next === current.current.book) return
    clock(at)
    update(() => next)
    return at
  }
  function forget(at?: number) {
    select(undefined)
    share(false)
    update((v) => (at === undefined ? emptyBook : { ...v, entries: v.entries.filter((e) => e.at !== at) }))
  }
  function dismiss() {
    const at = Date.now()
    clock(at)
    update((v) => ({ ...v, dismissed: at }))
  }
  return {
    ready,
    book,
    update,
    keep,
    keepCall,
    once: ready && once,
    forget,
    select,
    share,
    sharing: ready && sharing,
    focus: book.entries.find((e) => e.at === focus),
    suggestion: checkIn(book, now),
    dismiss,
  }
}
