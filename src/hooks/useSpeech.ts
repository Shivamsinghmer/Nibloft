import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { File, Paths } from 'expo-file-system'
import * as Speech from 'expo-speech'
import { useEffect, useRef } from 'react'
import { Alert, AppState } from 'react-native'
import { clips } from '../assets'
import { voiceIndex, type Preferences } from '../model'
import { synthesize } from '../services/api'
import { characterReply } from '../services/characterVoice'
import { toWave } from '../services/wave'
import type { Language } from '../services/language'

export function useSpeech({ who, lang, level }: Preferences, { locale, t, provider, language }: Language) {
  const player = useAudioPlayer(null, { updateInterval: 500 })
  const { didJustFinish } = useAudioPlayerStatus(player)
  const request = useRef<AbortController | null>(null)
  const cached = useRef<File | null>(null)
  function discard() {
    const file = cached.current
    cached.current = null
    try {
      if (file?.exists) file.delete()
    } catch {
      /* The OS can also evict cache files. */
    }
  }
  function stop() {
    request.current?.abort()
    request.current = null
    player.pause()
    void Speech.stop()
    discard()
  }
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') stop()
    })
    return () => {
      sub.remove()
      request.current?.abort()
      discard()
      void Speech.stop()
    }
  }, [])
  useEffect(() => {
    if (didJustFinish) discard()
  }, [didJustFinish])
  function say(text: string) {
    stop()
    Speech.speak(text, {
      language: locale,
      rate: [1.05, 0.93, 0.88][who],
      pitch: [1.45, 1.21, 1.32][who],
      onError: () => Alert.alert(t('Voice unavailable')),
    })
  }
  function speak(i: number, scene: number) {
    stop()
    try {
      player.replace(clips[voiceIndex(i, lang, scene)])
      player.shouldCorrectPitch = false
      player.setPlaybackRate([1.18, 1.08, 1.12][i])
      player.play()
    } catch {
      Alert.alert(t('Voice unavailable'))
    }
  }
  async function speakReply(text: string) {
    stop()
    if (level < 5 || AppState.currentState === 'background') return
    const job = new AbortController()
    request.current = job
    const timeout = setTimeout(() => job.abort(), 20000)
    try {
      const { pcm, rate } = await synthesize(
        { who, level, language: language[0] },
        text,
        provider,
        job.signal,
      )
      if (request.current !== job || job.signal.aborted) return
      const file = new File(Paths.cache, 'nibloft-' + Date.now() + '.wav')
      cached.current = file
      file.create()
      file.write(toWave(characterReply(pcm, rate, who), rate))
      player.replace({ uri: file.uri })
      player.setPlaybackRate(1)
      player.play()
    } catch {
      if (request.current === job) say(text)
    } finally {
      clearTimeout(timeout)
      if (request.current === job) request.current = null
    }
  }
  return { speak, say, stop, speakReply }
}
