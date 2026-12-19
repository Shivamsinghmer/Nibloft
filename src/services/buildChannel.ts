import { Platform } from 'react-native'
import { applicationId } from 'expo-application'

export const billingSandbox = applicationId === 'app.nibloft.companion.sandbox'
export const googlePlay =
  Platform.OS === 'android' &&
  applicationId === 'app.nibloft.companion' &&
  process.env.EXPO_PUBLIC_GOOGLE_PLAY_BILLING === '1'
export const scheme = billingSandbox ? 'niblofttest' : 'nibloft'

export function receiptFor(url: string, callback: string) {
  const prefix = callback + '?receipt='
  const value = url.startsWith(prefix) ? url.slice(prefix.length) : ''
  return /^[a-f0-9]{64}$/.test(value) ? value : undefined
}
