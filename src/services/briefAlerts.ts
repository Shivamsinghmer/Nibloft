import { NativeModules, Platform } from 'react-native'
import { counts, type Routine } from './day'
import type { Task } from '../model'
import type { Language } from './language'
import copy from '../data/brief-copy.json'

const native = Platform.OS === 'android' ? NativeModules.NibloftBriefing : null
export function briefPayload(
  tasks: Task[],
  routine: Routine,
  lang: number,
  who: number,
  { name, t }: Language,
) {
  const [heading, , check] = copy[lang - 1]
  const prompt =
    lang === 1
      ? ['Ready for a quick win?', 'Let’s find a good place to start.', 'One small step at a time.'][who]
      : t(['What’s next?', 'Let’s think it through together.', 'A little time for you'][who])
  return {
    name,
    heading,
    check,
    minute: routine.minute,
    afternoon: routine.afternoon,
    connected: !!routine.sources,
    automate: !!(routine.sources && routine.automation),
    review: t(routine.automation?.route ? 'Review before sending' : 'Plan my day'),
    suggested: copy[lang - 1][3],
    apps: t('Connected apps'),
    ...counts(tasks),
    tasks: t('My tasks'),
    prompt,
    empty: t('Nothing planned yet') + '. ' + t('What would help?'),
    plan: t('Plan my day'),
    later: t('In 20 minutes'),
  }
}
type Payload = ReturnType<typeof briefPayload>
export async function permission(ask: boolean, review = false) {
  const n = await import('expo-notifications')
  if (Platform.OS === 'android' && ask)
    await n.setNotificationChannelAsync('nibloft-briefs', {
      name: 'Nibloft',
      importance: n.AndroidImportance.DEFAULT,
      sound: 'nibloft_chime.wav',
    })
  let grant = await n.getPermissionsAsync()
  if (!grant.granted && ask && grant.canAskAgain) grant = await n.requestPermissionsAsync()
  if (!grant.granted) return false
  if (Platform.OS === 'android') {
    const channel = await n.getNotificationChannelAsync('nibloft-briefs')
    if (channel?.importance === n.AndroidImportance.NONE) return false
    if (
      review &&
      (await n.getNotificationChannelAsync('nibloft-scheduled-review'))?.importance ===
        n.AndroidImportance.NONE
    )
      return false
  }
  return true
}
// Use stable identifiers on iOS and in clients without the Android receiver.
async function install(payload?: Payload, test = false) {
  if (native) return native.sync(payload ? JSON.stringify(payload) : null, test)
  const n = await import('expo-notifications')
  const ids = ['nibloft-am', 'nibloft-pm', 'nibloft-preview']
  if (!payload) {
    await Promise.all(ids.map((id) => n.cancelScheduledNotificationAsync(id)))
    return
  }
  const { minute, heading, check, name, prompt, afternoon } = payload
  const content = (label: string) => ({
    title: name + ' · ' + label,
    body: payload.automate
      ? payload.plan + ' · ' + payload.review
      : payload.connected
        ? payload.apps + ' · ' + prompt
        : prompt,
    data: { brief: true },
    sound: 'nibloft_chime.wav',
  })
  const daily = (m: number): import('expo-notifications').NotificationTriggerInput => ({
    type: n.SchedulableTriggerInputTypes.DAILY,
    hour: Math.floor(m / 60),
    minute: m % 60,
    channelId: 'nibloft-briefs',
  })
  await n.scheduleNotificationAsync({ identifier: ids[0], content: content(heading), trigger: daily(minute) })
  if (afternoon && (payload.open || payload.due.length || payload.connected))
    await n.scheduleNotificationAsync({ identifier: ids[1], content: content(check), trigger: daily(900) })
  else await n.cancelScheduledNotificationAsync(ids[1])
  if (test)
    await n.scheduleNotificationAsync({
      identifier: ids[2],
      content: content(heading),
      trigger: {
        type: n.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + 60000),
        channelId: 'nibloft-briefs',
      },
    })
}
let pending: Promise<void> = Promise.resolve()
export function syncAlerts(payload?: Payload, test = false) {
  pending = pending.catch(() => {}).then(() => install(payload, test))
  return pending
}
