import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio'
import { AppState } from 'react-native'

// Android pauses the activity during a permission request, even on some
// subsequent requests. Only arm the recording lifecycle after it resumes.
export async function microphoneReady() {
  const existing = await getRecordingPermissionsAsync()
  if (!existing.granted && !(await requestRecordingPermissionsAsync()).granted) return false
  if (AppState.currentState === 'active') return true
  return new Promise<boolean>((resolve) => {
    function finish(ok: boolean) {
      clearTimeout(timer)
      sub.remove()
      resolve(ok)
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') finish(true)
    })
    const timer = setTimeout(() => finish(false), 2500)
  })
}
