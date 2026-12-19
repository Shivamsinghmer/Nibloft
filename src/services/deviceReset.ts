import AsyncStorage from '@react-native-async-storage/async-storage'
import { NativeModules, Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { drainActivity } from '../hooks/useActivity'
import { drainBooks } from '../hooks/useStoredBook'
import { currentOwner, forgetDeviceSession } from '../hooks/useCloudAccount'
import { forgetPairing } from '../hooks/useLiveReplies'
import { configureChecks } from './dailyChecks'
import { resetMonitor } from './messageMonitor'
import { student } from './student'
import { syncAlerts } from './briefAlerts'
import { discardDialogs } from './dialogs'
import { drainProfile } from './storage'
import { forgetAccount } from './accounts'
import { ownedData, resetMarker, resetPlan } from './resetPlan'
import { currentLanguage, lastLanguageSlot } from '../data/languageSlots'

export async function pendingReset() {
  const saved = await AsyncStorage.getItem(resetMarker)
  if (saved === null) return 0
  const lang = Number(saved)
  if (!Number.isInteger(lang) || lang < 1 || lang > lastLanguageSlot) throw Error('invalid reset')
  return currentLanguage(lang)
}

async function forgetBooks() {
  if (Platform.OS === 'android') {
    await NativeModules.NibloftDeviceReset.removeLocalBooks()
    return
  }
  const owner = await currentOwner()
  if (owner) await SecureStore.deleteItemAsync('nibloft.locations.v1.' + owner)
  for (const level of [5, 6, 7])
    for (let lang = 0; lang <= lastLanguageSlot; lang++) {
      const keys = [0, 1, 2].flatMap((who) => {
        const key = ['nibloft.recall.v1', level, lang, who].join('.')
        return owner ? [key, key + '.device.' + owner, key + '.outbox.' + owner] : [key]
      })
      await Promise.all(keys.map((key) => SecureStore.deleteItemAsync(key)))
    }
}

let running: Promise<void> | undefined
export function resetDevice(lang: number) {
  if (running) return running
  running = resetPlan({
    mark: () => AsyncStorage.setItem(resetMarker, String(lang)),
    drain: async () => {
      await Promise.all([drainActivity(), drainBooks(), drainProfile()])
      discardDialogs()
    },
    stopAlerts: async () => {
      await resetMonitor()
      await configureChecks()
      await syncAlerts()
      const notifications = await import('expo-notifications')
      await notifications.cancelAllScheduledNotificationsAsync()
      await notifications.dismissAllNotificationsAsync()
      notifications.clearLastNotificationResponse()
    },
    forget: async () => {
      await forgetAccount('gmail')
      await forgetAccount('slack')
      await forgetPairing()
      await student.close(true)
      await forgetBooks()
      await forgetDeviceSession()
    },
    clear: async () => {
      const keys = ownedData(await AsyncStorage.getAllKeys())
      if (keys.length) await AsyncStorage.multiRemove(keys)
    },
    finish: async () => {
      discardDialogs()
      await AsyncStorage.removeItem(resetMarker)
    },
  }).finally(() => {
    running = undefined
  })
  return running
}
