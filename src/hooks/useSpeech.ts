import { toByteArray } from 'base64-js'
import { homeClips } from '../data/reactionClips'
import { reactionDelay, type Reaction } from '../three/homeReactions'
import samples from '../../landing/src/duo-voice.json'
import cueBank from '../data/voice-cues.json'
import { animateVoice, analyzeVoice, atTime, wordCues, cueMs } from '../services/articulation'
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio'
import { File, Paths } from 'expo-file-system'
import * as Speech from 'expo-speech'
import { useEffect, useRef } from 'react'
import { Alert } from '../services/dialogs'
import { AppState, NativeModules } from 'react-native'
import { clips } from '../assets'
import { voiceIndex, type Preferences } from '../model'
import { synthesize, voiceChoice } from '../services/api'
import { characterPitch, characterReply } from '../services/characterVoice'
import { spokenText } from '../services/spokenText'
import { toWave } from '../services/wave'
import { devicePCM } from '../services/deviceVoice'

const introductions = [
  { audio: require('../../landing/public/zippy-hello.wav'), ...samples.zippy },
  { audio: require('../../landing/public/folio-hello.wav'), ...samples.folio },
  { audio: require('../../landing/public/inky-hello.wav'), ...samples.inky },
  { audio: require('../../landing/public/lumi-hello.wav'), ...samples.lumi },
  { audio: require('../../landing/public/dash-hello.wav'), ...samples.dash },
]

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

export function useSpeech(prefs: Preferences, { locale, t, provider, language, regional }: Language) {
  const { who, lang, level, studio } = prefs
  const player = useAudioPlayer(null, { updateInterval: 90 })
  const generation = useRef(0)
  const detach = useRef<(() => void) | null>(null)
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const reacting = useRef(false)
  function resetFace() {
    clearTimeout(pending.current)
    pending.current = undefined
    reacting.current = false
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
      reacting.current,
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
  useEffect(() => {
    if (reacting.current) stop()
  }, [lang, who, prefs.lumi, prefs.dash, prefs.sound])
  function say(text: string, motion?: number, onFinish?: () => void, avatar?: number, automatic = false) {
    stop()
    const id = generation.current
    reacting.current = avatar !== undefined
    const voice = avatar ?? who
    const rate = [1.05, 0.93, 0.88, 0.97, 1.02][voice]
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
      pitch: voice === 3 ? 1.34 : voice === 4 ? 1.07 : characterPitch[who],
      onStart: () => {
        if (id !== generation.current) return
        anchor = Date.now()
        detach.current = animateVoice(
          voice,
          (now) => atTime(cues, now - anchor),
          motion,
          avatar !== undefined,
        )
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
          if (!automatic) Alert.alert(t('Voice unavailable'))
        }
      },
    })
  }
  // Home lines are fixed, local assets. They never enter chat history or
  // the synthesis endpoint. A new tap invalidates even a delayed punchline.
  function speakReaction(avatar: number, move: Reaction['move'], text: string, automatic = true) {
    if (!text || (automatic && !prefs.sound) || AppState.currentState === 'background') return
    stop()
    reacting.current = true
    const id = generation.current
    const clip = lang === 1 || lang === 2 ? homeClips[move][lang - 1] : undefined
    const cues = clip ? toByteArray(clip.cues) : undefined
    const delay = automatic ? reactionDelay(move, cues ? cues.length * cueMs : 1200) : 0
    const play = () => {
      if (id !== generation.current || AppState.currentState === 'background') return
      if (clip && cues) {
        try {
          player.replace(clip.audio)
          player.setPlaybackRate(1)
          syncPlayer(avatar, cues, 4)
          player.play()
          return
        } catch {
          /* A missing local asset can still use the device voice. */
        }
      }
      say(text, 4, undefined, avatar, automatic)
    }
    if (delay) pending.current = setTimeout(play, delay)
    else play()
  }
  function speak(i: number, scene: number, motion?: number) {
    stop()
    try {
      const index = voiceIndex(i, lang, scene)
      const intro =
        lang === 1 && scene === 2
          ? introductions[i === 0 && prefs.dash ? 4 : i === 2 && prefs.lumi ? 3 : i]
          : undefined
      player.replace(intro?.audio ?? clips[index])
      syncPlayer(i, toByteArray(intro?.cues ?? cueBank[index]), motion ?? [4, 3, 1][scene])
      // Bundled lines already have their character effect baked into the recording.
      player.setPlaybackRate(1)
      player.play()
    } catch {
      resetFace()
      Alert.alert(t('Voice unavailable'))
    }
  }
  async function speakReply(text: string, motion?: number, automatic = false) {
    stop()
    if (level < 5 || AppState.currentState === 'background') return
    const job = new AbortController()
    request.current = job
    const timeout = setTimeout(() => job.abort(), 20000)
    try {
      const local =
        !studio && (automatic || (!regional && provider === 'Sarvam'))
          ? await phoneVoice(locale, text, who, job.signal)
          : undefined
      if (request.current !== job || job.signal.aborted) return
      if (automatic && !local && !studio) return say(text, motion)
      const {
        pcm,
        rate,
        studio: direct,
      } = local
        ? { ...local, studio: false }
        : await synthesize(
            { who, level, language: language[0], ...voiceChoice(prefs) },
            text,
            provider,
            job.signal,
          )
      if (request.current !== job || job.signal.aborted) return
      const file = new File(Paths.cache, 'nibloft-' + Date.now() + '.wav')
      cached.current = file
      file.create()
      const audio = direct ? pcm : characterReply(pcm, rate, who)
      file.write(toWave(audio, rate))
      player.replace({ uri: file.uri })
      player.setPlaybackRate(1)
      syncPlayer(who, analyzeVoice(new Int16Array(audio), rate), motion)
      player.play()
    } catch {
      if (request.current === job) {
        if (studio || regional || !device) say(text, motion)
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
  return { speak, say, stop, speakReply, speakReaction }
}
