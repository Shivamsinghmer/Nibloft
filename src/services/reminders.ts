import { Platform } from 'react-native'
export async function schedule(due: number, text: string, who: string, id: string, daily = false) {
  const n = await import('expo-notifications')
  let channelId = 'reminders-play'
  if (Platform.OS === 'android') {
    const old = await n.getNotificationChannelAsync('reminders')
    if (old && (old.importance < n.AndroidImportance.HIGH || old.sound !== 'default')) channelId = 'reminders'
    else
      await n.setNotificationChannelAsync(channelId, {
        sound: 'nibloft_chime.wav',
        name: 'Nibloft',
        importance: n.AndroidImportance.HIGH,
        lockscreenVisibility: n.AndroidNotificationVisibility.PRIVATE,
      })
  }
  let grant = await n.getPermissionsAsync()
  if (!grant.granted && grant.canAskAgain) grant = await n.requestPermissionsAsync()
  if (!grant.granted) throw Error('permission')
  return await n.scheduleNotificationAsync({
    content: { title: who + ' · Nibloft', body: text, data: { task: id }, sound: 'nibloft_chime.wav' },
    trigger: daily
      ? {
          type: n.SchedulableTriggerInputTypes.DAILY,
          hour: new Date(due).getHours(),
          minute: new Date(due).getMinutes(),
          channelId,
        }
      : { type: n.SchedulableTriggerInputTypes.DATE, date: new Date(due), channelId },
  })
}
export async function cancel(id?: string) {
  if (!id) return
  const n = await import('expo-notifications')
  await n.cancelScheduledNotificationAsync(id)
}
export async function onReminder(open: (brief: boolean, alerts?: boolean) => void) {
  const n = await import('expo-notifications')
  n.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
  const handle = (response: nativeResponse | null) => {
    const data = response?.notification.request.content.data
    if (data?.task || data?.brief || data?.messageReview === true) {
      open(!!data.brief, data.messageReview === true)
      void n.clearLastNotificationResponseAsync()
    }
  }
  type nativeResponse = import('expo-notifications').NotificationResponse
  const sub = n.addNotificationResponseReceivedListener(handle)
  handle(await n.getLastNotificationResponseAsync())
  return () => sub.remove()
}
