import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Preferences, Task } from '../model'
import { decodeProfile } from '../model'
const key = 'nibloft.mobile.v1'
export async function restore() {
  return decodeProfile(await AsyncStorage.getItem(key))
}

// Serialize writes so a slower previous save cannot overwrite a newer task list.
let saving = Promise.resolve()
export const drainProfile = () => saving.catch(() => {})
export function persist(prefs: Preferences, tasks: Task[]) {
  const data = JSON.stringify({ prefs, tasks })
  saving = saving.catch(() => {}).then(() => AsyncStorage.setItem(key, data))
  return saving
}
