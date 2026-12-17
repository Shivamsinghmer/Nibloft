import { toByteArray } from 'base64-js'
import cueBank from '../data/voice-cues.json'
import { animateVoice, analyzeVoice, atTime, wordCues } from '../services/articulation'
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio'
import { File, Paths } from 'expo-file-system'
import * as Speech from 'expo-speech'
import { useEffect, useRef } from 'react'
import { Alert } from '../services/dialogs'
import { AppState, NativeModules } from 'react-native'
import { clips } from '../assets'
import { voiceIndex, type Preferences } from '../model'
import { synthesize } from '../services/api'
import { characterReply } from '../services/characterVoice'
import { spokenText } from '../services/spokenText'
import { toWave } from '../services/wave'
import { devicePCM } from '../services/deviceVoice'

const device = NativeModules.NibloftDeviceSpeech
async function phoneVoice(locale: string, text: string, who: number, signal: AbortSignal) {
  if (!device || signal.aborted) return
  const cancel = () => device.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const uri = await device.render(locale, spokenText(text), who)
    if (!uri) return
    const file = new File(uri)
    try {
      if (!signal.aborted) return { pcm: devicePCM(await file.bytes()), rate: 24000 }
    } finally {
      if (file.exists) file.delete()
    }
  } catch {
    // The engine may not have a local voice for this locale.
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}
import type { Language } from '../services/language'

export function useSpeech(
  { who, lang, level }: Preferences,
  { locale, t, provider, language, regional }: Language,
) {
  const player = useAudioPlayer(null, { updateInterval: 90 })
  const generation = useRef(0)
  const detach = useRef<(() => void) | null>(null)
  function resetFace() {
    generation.current++
    detach.current?.()
    detach.current = null
  }
  function syncPlayer(i: number, cues: Uint8Array, motion?: number) {
    const id = generation.current
    let time = 0,
      speed = 1,
      anchor = 0,
      playing = false,
      started = false
    const release = animateVoice(
      i,
      (now) => atTime(cues, playing ? time + Math.min(180, now - anchor) * speed : -1),
      motion,
    )
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (id !== generation.current) return
      if (status.didJustFinish && started) {
        resetFace()
        discard()
        return
      }
      playing = status.playing && !status.isBuffering && !status.mute
      started = started || playing
      time = status.currentTime * 1000
      speed = status.playbackRate || 1
      anchor = Date.now()
    })
    detach.current = () => {
      subscription.remove()
      release()
    }
  }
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
    resetFace()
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
      resetFace()
      request.current?.abort()
      discard()
      void Speech.stop()
    }
  }, [])
  function say(text: string, motion?: number, onFinish?: () => void) {
    stop()
    const id = generation.current
    const rate = [1.05, 0.93, 0.88][who]
    const spoken = spokenText(text)
    let cues = wordCues(spoken, rate)
    let anchor = Date.now()
    const finish = () => {
      if (id === generation.current) {
        resetFace()
        onFinish?.()
      }
    }
    Speech.speak(spoken, {
      language: locale,
      rate,
      pitch: [1.54, 1.46, 1.39][who],
      onStart: () => {
        if (id !== generation.current) return
        anchor = Date.now()
        detach.current = animateVoice(who, (now) => atTime(cues, now - anchor), motion)
      },
      onBoundary: ({ charIndex, charLength }: { charIndex: number; charLength: number }) => {
        if (id !== generation.current || !Number.isFinite(charIndex)) return
        cues = wordCues(spoken.slice(charIndex, charIndex + (charLength || 1)), rate)
        anchor = Date.now()
      },
      onDone: finish,
      onStopped: finish,
      onError: () => {
        if (id === generation.current) {
          finish()
          Alert.alert(t('Voice unavailable'))
        }
      },
    })
  }
  function speak(i: number, scene: number, motion?: number) {
    stop()
    try {
      const index = voiceIndex(i, lang, scene)
      player.replace(clips[index])
      syncPlayer(i, toByteArray(cueBank[index]), motion ?? [4, 3, 1][scene])
      player.shouldCorrectPitch = false
      player.setPlaybackRate([1.18, 1.08, 1.12][i])
      player.play()
    } catch {
      resetFace()
      Alert.alert(t('Voice unavailable'))
    }
  }
  async function speakReply(text: string, motion?: number) {
    stop()
    if (level < 5 || AppState.currentState === 'background') return
    const job = new AbortController()
    request.current = job
    const timeout = setTimeout(() => job.abort(), 20000)
    try {
      const local =
        !regional && provider === 'Sarvam' ? await phoneVoice(locale, text, who, job.signal) : undefined
      if (request.current !== job || job.signal.aborted) return
      const { pcm, rate } =
        local ?? (await synthesize({ who, level, language: language[0] }, text, provider, job.signal))
      if (request.current !== job || job.signal.aborted) return
      const file = new File(Paths.cache, 'nibloft-' + Date.now() + '.wav')
      cached.current = file
      file.create()
      const audio = characterReply(pcm, rate, who)
      file.write(toWave(audio, rate))
      player.replace({ uri: file.uri })
      player.setPlaybackRate(1)
      syncPlayer(who, analyzeVoice(new Int16Array(audio), rate), motion)
      player.play()
    } catch {
      if (request.current === job) {
        if (regional || !device) say(text, motion)
        else {
          stop()
          Alert.alert(t('Voice unavailable'))
        }
      }
    } finally {
      clearTimeout(timeout)
      if (request.current === job) request.current = null
    }
  }
  return { speak, say, stop, speakReply }
}
