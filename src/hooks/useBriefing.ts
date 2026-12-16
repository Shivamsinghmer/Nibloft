import { useEffect, useRef, useState } from 'react'
import { Alert } from '../services/dialogs'
import { AppState, Linking } from 'react-native'
import { briefPayload, permission, syncAlerts } from '../services/briefAlerts'
import { configureChecks } from '../services/dailyChecks'
import { dayPlan, message, type Routine } from '../services/day'
import type { Language } from '../services/language'
import type { Preferences, Task } from '../model'
import copy from '../data/brief-copy.json'

export function useBriefing(
  prefs: Preferences,
  tasks: Task[],
  language: Language,
  update: (p: Partial<Preferences>) => void,
  show: () => void,
) {
  const { t } = language
  const { who, lang, routine, level, ready } = prefs
  const [now, setNow] = useState(Date.now)
  const [saving, setSaving] = useState(false)
  const [blocked, block] = useState(false)
  const [preview, setPreview] = useState(0)
  const showCurrent = useRef(show)
  showCurrent.current = show
  const labels = copy[lang - 1]
  const duration = level < 2 ? 10 : level < 5 ? 20 : 25
  const start = routine?.minute ?? 480
  const today = dayPlan(tasks, now, start, duration)
  const summary = message(who, lang, t, today, now)
  const hour = new Date(now).getHours()
  const morning = hour >= 4 && hour < 12 && (!routine || hour * 60 + new Date(now).getMinutes() >= start)
  const payload = (setting: Routine) => briefPayload(tasks, setting, lang, who, language)
  const raw = routine ? JSON.stringify(payload(routine)) : ''
  useEffect(() => {
    if (!ready) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    function refresh() {
      setNow(Date.now())
      if (routine)
        void permission(false, !!routine.automation)
          .then((ok) => block(!ok))
          .catch(() => block(true))
    }
    refresh()
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh()
    })
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [ready, routine])
  useEffect(() => {
    if (!ready) return
    const receive = (url: string | null) => {
      if (url === 'nibloft://brief') showCurrent.current()
    }
    const sub = Linking.addEventListener('url', (event) => receive(event.url))
    void Linking.getInitialURL()
      .then(receive)
      .catch(() => {})
    return () => sub.remove()
  }, [ready])
  useEffect(() => {
    if (!ready) return
    void syncAlerts(raw ? JSON.parse(raw) : undefined).catch(() => block(true))
  }, [ready, raw])
  async function configure(setting?: Routine, test = false) {
    if (saving) return false
    setSaving(true)
    try {
      if (setting && !(await permission(true, !!setting.automation))) {
        block(true)
        Alert.alert(t('Notifications'), t('Allow notifications in your device settings to get reminders.'), [
          { text: t('Cancel') },
          { text: t('Open settings'), onPress: () => void Linking.openSettings() },
        ])
        return false
      }
      await syncAlerts(setting ? payload(setting) : undefined, test)
      block(false)
      setPreview(test ? Date.now() + 60000 : 0)
      if (!test) {
        try {
          if (setting?.sources || routine?.sources) await configureChecks(setting?.sources)
        } catch {
          await syncAlerts(routine ? payload(routine) : undefined)
          throw Error('schedule')
        }
        update({ routine: setting })
      }
      return true
    } catch {
      Alert.alert(t('Could not save changes.'))
      return false
    } finally {
      setSaving(false)
    }
  }
  return {
    labels,
    now,
    summary,
    today,
    duration,
    morning,
    configure,
    saving,
    blocked,
    preview,
    start,
    refresh: () => setNow(Date.now()),
  }
}
