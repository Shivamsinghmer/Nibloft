import { setAudioModeAsync, useAudioPlayer } from 'expo-audio'
import * as Speech from 'expo-speech'
import { useEffect } from 'react'
import { Alert } from 'react-native'
import { clips } from '../assets'
import { voiceIndex, type Preferences } from '../model'

import { type Language } from '../services/language'
export function useSpeech({ who, lang }: Preferences, { locale, t }: Language) {
  const player = useAudioPlayer(null)
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
    return () => {
      void Speech.stop()
    }
  }, [])
  function stop() {
    player.pause()
    void Speech.stop()
  }
  function say(text: string) {
    stop()
    Speech.speak(text, {
      language: locale,
      rate: [1.05, 0.93, 0.88][who],
      pitch: [1.24, 1.01, 1.13][who],
      onError: () => Alert.alert(t('Voice unavailable')),
    })
  }
  function speak(i: number, scene: number) {
    stop()
    try {
      player.replace(clips[voiceIndex(i, lang, scene)])
      player.play()
    } catch {
      Alert.alert(t('Voice unavailable'))
    }
  }
  return { speak, say, stop }
}
