import storageCopy from '../data/storage-copy.json'
import cloudCopy from '../data/cloud-copy.json'
import { useCloudAccount } from './useCloudAccount'
import { safeNote, storeCall, type CallNote } from '../services/callNotes'
import { useState, useEffect, useMemo } from 'react'
import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto'
import { personalCheckIn } from '../services/personalCheckIn'
import { useMemoryLocations } from './useMemoryLocations'
import { useStoredBook } from './useStoredBook'
import {
  visibleNotes,
  inCloud,
  remoteKind,
  withoutVisible,
  type StorageKind,
} from '../services/memoryStorage'
import { Alert } from '../services/dialogs'
import { AppState } from 'react-native'
import type { Preferences, Task } from '../model'
import { bookKey, emptyBook, prune, remember, type MemoryItem } from '../services/recall'

export function useRecall(prefs: Preferences, t: (s: string) => string, tasks: Task[]) {
  const copy = cloudCopy[prefs.lang - 1] ?? cloudCopy[0]
  const profile = bookKey(prefs)
  const cloud = useCloudAccount(profile, prefs.deviceFirst)
  const { notebook, account } = cloud
  const key = !profile || cloud.blocked ? '' : account ? profile + '.outbox.' + account : profile
  const [scope, setScope] = useState<{ key: string; id: string }>()
  useEffect(() => {
    if (!key) return
    let active = true
    void digestStringAsync(CryptoDigestAlgorithm.SHA256, 'planner.' + key)
      .then((id) => {
        if (active) setScope({ key, id })
      })
      .catch(() => {
        if (active) setScope(undefined)
      })
    return () => {
      active = false
    }
  }, [key])
  const [remote, setRemote] = useState<{ key: string; entries: MemoryItem[] }>({ key: '', entries: [] })
  const [syncError, setError] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [revision, refresh] = useState(0)
  const reload = () => refresh((v) => v + 1)
  const main = useStoredBook(key, !!notebook, failed)
  const device = useStoredBook(account ? profile + '.device.' + account : '', false, failed)
  const { current, update } = main
  const storage = useMemoryLocations(account, failed)
  const { locations } = storage
  const online = !!notebook && (locations.chat || locations.calls)
  const [focus, setFocus] = useState<number>()
  const [once, permit] = useState(false)
  function select(at?: number, allowOnce = false) {
    setFocus(at)
    permit(!!at && allowOnce)
  }
  const [sharing, share] = useState(false)
  const [now, clock] = useState(Date.now)
  const ready = main.ready && !cloud.busy && storage.ready && (!account || device.ready)
  const plannerScope = ready && scope?.key === key ? scope.id : undefined
  const pendingNotes = useMemo(
    () => main.book.entries.filter((item) => inCloud(item, locations)),
    [main.book, locations],
  )
  const book = useMemo(
    () =>
      !ready
        ? emptyBook
        : notebook
          ? {
              ...main.book,
              entries: visibleNotes(
                locations,
                device.book.entries,
                pendingNotes,
                remote.key === key ? remote.entries : [],
              ),
            }
          : main.book,
    [ready, notebook, main.book, locations, device.book.entries, pendingNotes, remote, key],
  )
  const suggestions = useMemo(
    () => ({
      suggestion: personalCheckIn(book, tasks, plannerScope, now),
      related: focus ? personalCheckIn(book, tasks, plannerScope, now, focus)?.task : undefined,
    }),
    [book, tasks, plannerScope, now, focus],
  )
  function failed() {
    Alert.alert(t('Could not save changes.'))
  }
  useEffect(() => {
    select(undefined)
    share(false)
    setRemote({ key: '', entries: [] })
    setError(false)
    setSyncing(false)
  }, [key, locations])
  useEffect(() => {
    if (!ready) return
    const timer = setInterval(() => clock(Date.now()), 60000)
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') clock(Date.now())
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [ready])
  // Only unsent notes for active cloud destinations may leave this phone.
  useEffect(() => {
    if (!notebook || !ready || !online) return
    let active = true
    const batch = current.current.book.entries.filter((item) => inCloud(item, locations))
    setSyncing(true)
    async function sync(api: NonNullable<typeof notebook>) {
      for (const item of batch) {
        if (!active) return
        await api.save(item)
        if (!active) return
        setRemote((old) => ({ key, entries: [item, ...old.entries.filter((e) => e.at !== item.at)] }))
        update((v) => ({ ...v, entries: v.entries.filter((e) => e.at !== item.at) }))
      }
      const entries = await api.list(remoteKind(locations))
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
  }, [ready, key, notebook, online, locations, revision])
  useEffect(() => {
    if (!online || !ready) return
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
  }, [online, ready])
  function toggleStorage(kind: StorageKind) {
    if (!ready) return
    select(undefined)
    share(false)
    return storage.toggle(kind)
  }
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
    if (!ready || current.current.key !== key) return false
    if (locations.chat) return enqueue({ text, at })
    const local = notebook ? device : main
    local.update((v) => remember(v, text, at))
    return true
  }
  function keepCall(note: CallNote) {
    if (!ready || current.current.key !== key) return
    const at = Date.now()
    const local = notebook && !locations.calls ? device : main
    const previous = local.current.current.book
    const next = storeCall(previous, note, at)
    if (next === previous) return
    clock(at)
    if (locations.calls) return enqueue(next.entries[0]) ? at : undefined
    local.update(() => next)
    return at
  }
  function forget(at?: number) {
    select(undefined)
    share(false)
    if (!ready || current.current.key !== key) return
    const target = book.entries.find((item) => item.at === at)
    if (at !== undefined && !target) return
    if (notebook && (!target || !inCloud(target, locations)))
      device.update((v) => ({ ...v, entries: withoutVisible(v.entries, locations, false, at) }))
    if (notebook && online && (!target || inCloud(target, locations))) {
      reload()
      void notebook
        .remove(at, remoteKind(locations))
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
    if (!notebook || !target || inCloud(target, locations)) {
      update((v) => ({
        ...v,
        entries: withoutVisible(v.entries, locations, !!notebook, at),
        dismissed: undefined,
      }))
    }
  }
  function dismiss() {
    const at = Date.now()
    clock(at)
    update((v) => ({ ...v, dismissed: at }))
  }
  return {
    ready,
    storage: {
      labels: storageCopy[prefs.lang - 1] ?? storageCopy[0],
      locations,
      toggle: toggleStorage,
      saving: storage.saving,
      online,
    },
    destination: locations.chat ? copy[0] : t('Remember on this device'),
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
    plannerScope,
    ...suggestions,
    dismiss,
  }
}
