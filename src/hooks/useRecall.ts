import cloudCopy from '../data/cloud-copy.json'
import { useCloudAccount } from './useCloudAccount'
import { safeNote, storeCall, type CallNote } from '../services/callNotes'
import { useState, useEffect, useRef } from 'react'
import { Alert, AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import type { Preferences } from '../model'
import {
  bookKey,
  readBook,
  emptyBook,
  prune,
  remember,
  checkIn,
  type Book,
  type MemoryItem,
} from '../services/recall'

// Serialize saves and reads across profile switches, including a fast switch back.
let pending = Promise.resolve()
export function useRecall(prefs: Preferences, t: (s: string) => string) {
  const copy = cloudCopy[prefs.lang - 1] ?? cloudCopy[0]
  const profile = bookKey(prefs)
  const cloud = useCloudAccount(profile)
  const { notebook, account } = cloud
  const key = !profile || cloud.blocked ? '' : account ? profile + '.outbox.' + account : profile
  const [remote, setRemote] = useState<{ key: string; entries: MemoryItem[] }>({ key: '', entries: [] })
  const [syncError, setError] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [revision, refresh] = useState(0)
  const reload = () => refresh((v) => v + 1)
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
  const ready = !!key && !cloud.busy && snapshot.key === key
  const local = ready ? snapshot.book : emptyBook
  const pendingNotes = notebook ? local.entries : []
  const book =
    notebook && ready && remote.key === key
      ? {
          ...local,
          entries: [
            ...pendingNotes,
            ...remote.entries.filter((e) => !pendingNotes.some((p) => p.at === e.at)),
          ].sort((a, b) => b.at - a.at),
        }
      : local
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
    setRemote({ key: '', entries: [] })
    setError(false)
    setSyncing(false)
    apply('', emptyBook)
    if (!key) return
    pending = pending
      .then(async () => {
        const raw = await SecureStore.getItemAsync(key)
        if (!alive) return
        const value = readBook(raw, Date.now(), !!notebook)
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
        if (!notebook && !next.calls && !next.auto && !next.entries.length && !next.prompts)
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
  // Only unsent notes and device preferences are kept in the encrypted
  // outbox. A downloaded notebook must never be written back as a new save.
  useEffect(() => {
    if (!notebook || !ready) return
    let active = true
    const batch = current.current.book.entries.slice()
    setSyncing(true)
    async function sync(api: NonNullable<typeof notebook>) {
      for (const item of batch) {
        if (!active) return
        await api.save(item)
        if (!active) return
        setRemote((old) => ({ key, entries: [item, ...old.entries.filter((e) => e.at !== item.at)] }))
        update((v) => ({ ...v, entries: v.entries.filter((e) => e.at !== item.at) }))
      }
      const entries = await api.list()
      if (active) {
        setRemote({ key, entries })
        setError(false)
      }
    }
    sync(notebook)
      .catch(() => {
        if (active) setError(true)
      })
      .finally(() => {
        if (active) setSyncing(false)
      })
    return () => {
      active = false
    }
  }, [ready, key, notebook, revision])
  useEffect(() => {
    if (!notebook || !ready) return
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') reload()
    }, 120000)
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reload()
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [notebook, ready])
  function enqueue(item: MemoryItem) {
    if (
      !ready ||
      current.current.key !== key ||
      !safeNote(item.text) ||
      (item.reply && !safeNote(item.reply))
    ) {
      failed()
      return false
    }
    const before = current.current.book
    const next = prune({ ...before, entries: [item, ...before.entries] }, Date.now())
    if (next.entries.length !== before.entries.length + 1) {
      failed()
      return false
    }
    update(() => next)
    reload()
    return true
  }
  function keep(text: string) {
    const at = Date.now()
    clock(at)
    if (notebook) return enqueue({ text, at })
    update((v) => remember(v, text, at))
    return true
  }
  function keepCall(note: CallNote) {
    if (!ready || current.current.key !== key) return
    const at = Date.now()
    const next = storeCall(current.current.book, note, at)
    if (next === current.current.book) return
    clock(at)
    if (notebook) return enqueue(next.entries[0]) ? at : undefined
    update(() => next)
    return at
  }
  function forget(at?: number) {
    select(undefined)
    share(false)
    if (notebook) {
      reload()
      void notebook
        .remove(at)
        .then(() => {
          if (current.current.key === key) {
            setRemote((prev) => ({
              key,
              entries: prev.entries.filter((e) => at !== undefined && e.at !== at),
            }))
            reload()
          }
        })
        .catch(() => {
          if (current.current.key === key) {
            setError(true)
            failed()
          }
        })
    }
    update((v) =>
      at === undefined
        ? notebook
          ? { ...v, entries: [], dismissed: undefined }
          : emptyBook
        : { ...v, entries: v.entries.filter((e) => e.at !== at) },
    )
  }
  function dismiss() {
    const at = Date.now()
    clock(at)
    update((v) => ({ ...v, dismissed: at }))
  }
  return {
    ready,
    destination: notebook ? copy[0] : t('Remember on this device'),
    cloud: { ...cloud, copy, connected: !!notebook, reload, syncing, syncError, unsent: pendingNotes.length },
    findCall: (at?: number) => book.entries.find((e) => e.call && (at === undefined || e.at === at)),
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
