import { applySlots, type Slot } from '../services/day'
import { runPlan, type Plan, type Step } from '../services/actions'
import { persist } from '../services/storage'
import { useEffect, useRef, useState } from 'react'
import { Alert } from '../services/dialogs'
import { clockMessage, clockRequest } from '../services/deviceClock'
import { AppState, Keyboard, Linking, NativeModules, Platform } from 'react-native'
import { dueTime, type Task, type Preferences } from '../model'
import { cancel, onReminder, schedule } from '../services/reminders'

import type { Dispatch, RefObject, SetStateAction } from 'react'
import { type Language } from '../services/language'
export function usePlanner(
  prefs: Preferences,
  tasks: Task[],
  setTasks: Dispatch<SetStateAction<Task[]>>,
  allowSave: RefObject<boolean>,
  { t, name }: Language,
  sheet: (panel: string) => void,
  showPlanner: (brief: boolean, alerts?: boolean) => void,
  plannerScope?: string,
) {
  const [newTask, taskText] = useState('')
  const [selected, select] = useState('')
  const [busy, working] = useState(false)
  const locked = useRef(false)
  const current = useRef({ tasks, prefs })
  current.current = { tasks, prefs }
  const pendingClock = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  useEffect(
    () => () => {
      for (const timer of pendingClock.current.values()) clearTimeout(timer)
      pendingClock.current.clear()
    },
    [],
  )
  function stopClock(task: Task) {
    clearTimeout(pendingClock.current.get(task.id))
    pendingClock.current.delete(task.id)
    if ((task.clock === 'alarm' || task.clock === 'timer') && task.due && task.due > Date.now())
      Alert.alert('Clock', clockMessage(prefs.lang, 'manage'))
  }
  // Hand off only a newly committed standalone reminder. Never replay on
  // hydration, background work, daily schedules or multi-step day plans.
  function sendClock(item: Task, grace = false, relative = false) {
    if (Platform.OS !== 'android' || !item.due || item.daily || item.done || !item.alarm) return
    const { id, due, alarm } = item
    function mark(clock: Task['clock']) {
      setTasks((old) =>
        old.map((task) => (task.id === id && task.alarm === alarm ? { ...task, clock } : task)),
      )
    }
    const spec = clockRequest(due, Date.now(), false, relative)
    if (!spec) return mark('local')
    if (grace) mark('pending')
    const timer = setTimeout(
      async () => {
        if (pendingClock.current.get(id) !== timer) return
        pendingClock.current.delete(id)
        if (
          !allowSave.current ||
          AppState.currentState !== 'active' ||
          !current.current.tasks.some((task) => task.id === id && task.alarm === alarm && !task.done)
        ) {
          mark('local')
          return
        }
        try {
          const sent = await NativeModules.NibloftClock.request(spec.kind, due, spec.hour, spec.minute)
          mark(sent ? spec.kind : 'local')
        } catch {
          mark('local')
        }
      },
      grace ? 8000 : 300,
    )
    pendingClock.current.set(id, timer)
  }
  async function approvePlan(plan: Plan, items: Step[]) {
    if (
      locked.current ||
      busy ||
      !allowSave.current ||
      prefs.level < 5 ||
      tasks.some((task) => task.run === plan.id)
    )
      return false
    locked.current = true
    working(true)
    try {
      await runPlan(
        plan,
        items,
        (item, id) => schedule(item.due!, t('Your companion has a reminder for you.'), name, id, item.daily),
        cancel,
        async (items) => {
          const added = items.map((item) => ({ ...item, plannerScope }))
          if (current.current.prefs !== prefs || current.current.tasks !== tasks) throw Error('changed')
          await persist(prefs, [...tasks, ...added])
          setTasks((prev) => [...prev, ...added])
          if (added.length === 1) sendClock(added[0], plan.voiceReminder)
        },
      )
      return true
    } catch (e) {
      const problem = e instanceof Error ? e.message : ''
      if (problem === 'permission')
        Alert.alert(t('Notifications'), t('Allow notifications in your device settings to get reminders.'))
      else Alert.alert(t(problem === 'expired' ? 'Choose a time' : 'Could not save changes.'))
      return false
    } finally {
      working(false)
      locked.current = false
    }
  }
  async function undoRun(id: string) {
    if (locked.current || busy || !allowSave.current) return
    locked.current = true
    working(true)
    try {
      const matches = tasks.filter((task) => task.run === id)
      if (!matches.length) return false
      for (const item of matches) {
        await cancel(item.alarm)
        stopClock(item)
        setTasks((prev) => prev.filter((task) => task.id !== item.id))
      }
      return true
    } catch {
      Alert.alert(t('Could not save changes.'))
    } finally {
      working(false)
      locked.current = false
    }
  }
  const chosen = tasks.find((task) => task.id === selected)
  const reminders = prefs.ready
  useEffect(() => {
    if (!reminders) return
    let alive = true,
      remove: (() => void) | undefined
    onReminder((brief, alerts) => {
      if (alive) showPlanner(brief, alerts)
    })
      .then((off) => {
        if (alive) remove = off
        else off()
      })
      .catch(() => {})
    return () => {
      alive = false
      remove?.()
    }
  }, [reminders])
  const add = (title: string) => {
    if (!title.trim() || locked.current) return
    setTasks((prev) => [
      ...prev,
      { id: Date.now().toString(), name: title.trim(), done: false, plannerScope },
    ])
    taskText('')
    Keyboard.dismiss()
  }
  async function edit(task: Task, kind: 'delete' | 'check' | 'remove' | number | { due: number }) {
    if (busy || locked.current || !allowSave.current || !current.current.tasks.includes(task)) return false
    if (
      typeof kind === 'object' &&
      (task.daily ||
        task.done ||
        !Number.isFinite(kind.due) ||
        kind.due <= Date.now() ||
        kind.due > Date.now() + 366 * 86400000)
    )
      return false
    locked.current = true
    working(true)
    try {
      let due: number | undefined, alarm: string | undefined
      if (typeof kind === 'number' || typeof kind === 'object') {
        due = typeof kind === 'number' ? dueTime(Date.now(), kind) : kind.due
        alarm = await schedule(due, t('Your companion has a reminder for you.'), name, task.id)
      }
      try {
        if (
          !allowSave.current ||
          current.current.prefs !== prefs ||
          !current.current.tasks.includes(task) ||
          (due && due <= Date.now())
        ) {
          await cancel(alarm)
          Alert.alert(t('Could not save changes.'))
          return false
        }
        await cancel(task.alarm)
        stopClock(task)
      } catch (e) {
        await cancel(alarm)
        throw e
      }
      setTasks((prev) =>
        kind === 'delete'
          ? prev.filter((v) => v.id !== task.id)
          : prev.map((v) =>
              v.id !== task.id
                ? v
                : {
                    ...v,
                    alarm,
                    due,
                    clock: undefined,
                    daily: false,
                    done: kind === 'check' ? !v.done : v.done,
                  },
            ),
      )
      if (due) sendClock({ ...task, alarm, due, daily: false }, false, typeof kind === 'number' && kind > 0)
      sheet('')
      return true
    } catch {
      Alert.alert(t('Notifications'), t('Allow notifications in your device settings to get reminders.'), [
        { text: t('Cancel') },
        { text: t('Open settings'), onPress: () => void Linking.openSettings() },
      ])
      return false
    } finally {
      locked.current = false
      working(false)
    }
  }
  async function saveDay(slots: Slot[]) {
    if (locked.current || busy || !allowSave.current || !slots.length) return
    working(true)
    locked.current = true
    try {
      await applySlots(
        slots,
        (time, id) => schedule(time, t('Your companion has a reminder for you.'), name, id),
        cancel,
        async (updates) => {
          if (
            current.current.prefs !== prefs ||
            current.current.tasks !== tasks ||
            updates.some((item) => !tasks.some((v) => v.id === item.id && !v.alarm && !v.done))
          )
            throw Error('changed')
          const next = tasks.map((item) => updates.find((u) => u.id === item.id) ?? item)
          await persist(prefs, next)
          setTasks((prev) => prev.map((item) => updates.find((u) => u.id === item.id) ?? item))
        },
      )
      Alert.alert(t('Your reminder is set.'), t('My tasks') + ' · ' + slots.length)
    } catch (e) {
      Alert.alert(
        t('Notifications'),
        t(
          e instanceof Error && e.message === 'changed'
            ? 'Choose a time'
            : 'Allow notifications in your device settings to get reminders.',
        ),
      )
    } finally {
      working(false)
      locked.current = false
    }
  }
  // Only restore a plain local task. Never replay an alarm or a connected-app action.
  function restoreTask(task: Task, index: number) {
    if (
      locked.current ||
      !allowSave.current ||
      task.run ||
      task.alarm ||
      task.due ||
      task.clock ||
      task.result ||
      task.daily
    )
      return
    setTasks((prev) =>
      prev.some((v) => v.id === task.id) ? prev : [...prev.slice(0, index), task, ...prev.slice(index)],
    )
  }
  return { saveDay, approvePlan, undoRun, newTask, taskText, select, chosen, busy, add, edit, restoreTask }
}
