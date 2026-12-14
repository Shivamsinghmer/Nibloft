import { useEffect, useState } from 'react'
import { Alert, Keyboard, Linking } from 'react-native'
import { dueTime, type Task } from '../model'
import { cancel, onReminder, schedule } from '../services/reminders'

import type { Dispatch, RefObject, SetStateAction } from 'react'
import { type Language } from '../services/language'
export function usePlanner(
  tasks: Task[],
  setTasks: Dispatch<SetStateAction<Task[]>>,
  allowSave: RefObject<boolean>,
  { t, name }: Language,
  sheet: (panel: string) => void,
  showPlanner: () => void,
) {
  const [newTask, taskText] = useState('')
  const [selected, select] = useState('')
  const [busy, working] = useState(false)
  const chosen = tasks.find((task) => task.id === selected)
  const reminders = tasks.some((x) => !!x.alarm)
  useEffect(() => {
    if (!reminders) return
    let alive = true,
      remove: (() => void) | undefined
    onReminder(() => {
      if (alive) showPlanner()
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
    if (!title.trim()) return
    setTasks((prev) => [...prev, { id: Date.now().toString(), name: title.trim(), done: false }])
    taskText('')
    Keyboard.dismiss()
  }
  async function edit(task: Task, kind: 'delete' | 'check' | 'remove' | number) {
    if (busy || !allowSave.current) return
    working(true)
    try {
      let due: number | undefined, alarm: string | undefined
      if (typeof kind === 'number') {
        due = dueTime(Date.now(), kind)
        alarm = await schedule(due, t('Your companion has a reminder for you.'), name, task.id)
      }
      try {
        await cancel(task.alarm)
      } catch (e) {
        await cancel(alarm)
        throw e
      }
      setTasks((prev) =>
        kind === 'delete'
          ? prev.filter((v) => v.id !== task.id)
          : prev.map((v) =>
              v.id !== task.id ? v : { ...v, alarm, due, done: kind === 'check' ? !v.done : v.done },
            ),
      )
      sheet('')
    } catch {
      Alert.alert(t('Notifications'), t('Allow notifications in your device settings to get reminders.'), [
        { text: t('Cancel') },
        { text: t('Open settings'), onPress: () => void Linking.openSettings() },
      ])
    } finally {
      working(false)
    }
  }
  return { newTask, taskText, select, chosen, busy, add, edit }
}
