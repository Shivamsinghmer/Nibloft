import { animateVoice, callTimeline } from './articulation'
import { fromByteArray, toByteArray } from 'base64-js'
import { characterVoice } from './characterVoice'
import { NativeModules, NativeEventEmitter, Platform } from 'react-native'
import { agentSession, type Identity } from './api'

// Use the Android PCM and echo cancellation modules from sarvam-conv-ai-sdk.
// Keeping the transport separate avoids passing an API key to the mobile SDK.
const input = NativeModules.AudioSessionModule
const output = NativeModules.SarvamAudioPlayback
export const canCall = Platform.OS === 'android' && !!input?.startRecordingWithAEC && !!output?.playAudioChunk

export type CallPhase = 'connecting' | 'listening' | 'speaking'
let released = Promise.resolve()

export function startCall(
  identity: Identity,
  state: (phase: CallPhase) => void,
  ended: (failed: boolean) => void,
  onTurn: (text: string) => void,
) {
  const controller = new AbortController()
  const { signal } = controller
  let socket: WebSocket | undefined
  let subscription: { remove: () => void } | undefined
  let clock: ReturnType<typeof setInterval> | undefined
  let timeline = callTimeline()
  let polling = false,
    lastVoice = 0,
    speaking = false
  const releaseFace = animateVoice(identity.who, (now) => timeline.read(now))
  async function samplePlayback() {
    if (polling || signal.aborted) return
    polling = true
    const current = timeline
    try {
      const playback = await output.getState()
      if (signal.aborted || current !== timeline) return
      const now = Date.now()
      if (!Number.isFinite(playback.playedFrames)) return
      timeline.sync(
        playback.playedFrames,
        playback.hasStartedPlaying && !playback.isBuffering && !playback.isPaused,
        now,
      )
      if (timeline.read(now).open > 0.04) lastVoice = now
      const audible = now - lastVoice < 285
      if (audible !== speaking) {
        speaking = audible
        state(audible ? 'speaking' : 'listening')
      }
    } catch {
      // A lost animation update must never stop audio playback.
    } finally {
      polling = false
    }
  }
  let voice = characterVoice(identity.who, 16000)
  let ready = false
  let opened = false
  let lastAudio = Date.now()
  const timeout = setTimeout(() => finish(true), 25000)
  const limit = setTimeout(() => finish(false), 180000)
  const watchdog = setInterval(() => {
    if (ready && Date.now() - lastAudio > 20000) finish(true)
  }, 5000)
  function send(type: string, data: object = {}) {
    if (socket?.readyState === WebSocket.OPEN)
      socket.send(
        JSON.stringify({ type: 'client.' + type, origin: 'client', timestamp: Date.now() / 1000, ...data }),
      )
  }
  function finish(failed = false) {
    if (signal.aborted) return
    controller.abort()
    clearTimeout(timeout)
    clearTimeout(limit)
    clearInterval(clock)
    releaseFace()
    clearInterval(watchdog)
    subscription?.remove()
    try {
      send('action.interaction_end')
    } catch {}
    socket?.close()
    if (opened) {
      released = (async () => {
        await input.stopRecordingWithAEC().catch(() => {})
        await output.stopPlayback().catch(() => {})
        await output.release().catch(() => {})
        await input.resetAudioMode().catch(() => {})
      })()
    }
    ended(failed)
  }
  async function connect() {
    const info = await agentSession(identity, signal)
    await released
    if (signal.aborted) return
    opened = true
    await input.setVoiceChatMode()
    if (signal.aborted) return
    await output.configureBuffering(4, 1, 4, 32)
    if (signal.aborted) return
    await output.initialize(16000)
    if (signal.aborted) return
    await output.startPlayback()
    if (signal.aborted) return
    clock = setInterval(() => void samplePlayback(), 45)
    const ws = new WebSocket(info.url)
    socket = ws
    ws.onerror = () => finish(true)
    ws.onclose = () => finish(true)
    ws.onopen = () => {
      if (signal.aborted) return ws.close()
      send('action.interaction_start', { initial_language_name: info.language })
      subscription = new NativeEventEmitter(input).addListener('onAudioData', ({ audioData }) => {
        if (!signal.aborted)
          send('media.audio_chunk', { audio_base64: audioData, format: 'audio/wav', sample_rate: 16000 })
      })
      input.startRecordingWithAEC().catch(() => finish(true))
    }
    ws.onmessage = ({ data }) => {
      if (signal.aborted) return
      lastAudio = Date.now()
      try {
        const msg = JSON.parse(data)
        switch (msg.type) {
          case 'server.action.interaction_connected':
            ready = true
            clearTimeout(timeout)
            state('listening')
            break
          case 'server.system.ping':
            send('system.pong', { event_id: msg.event_id })
            break
          case 'server.event.transcription':
            if (msg.role === 'user' && typeof msg.content === 'string') onTurn(msg.content)
            break
          case 'server.event.user_speech_start':
            onTurn('')
            break
          case 'server.event.user_interrupt':
            lastVoice = 0
            speaking = false
            timeline = callTimeline()
            onTurn('')
            voice = characterVoice(identity.who, 16000)
            output.interrupt().catch(() => finish(true))
            state('listening')
            break
          case 'server.action.interaction_end':
            finish()
            break
          case 'server.media.audio_chunk': {
            // Sarvam sends 8 kHz silence before negotiating 16 kHz PCM.
            if (msg.sample_rate !== 16000 || !msg.audio_base64) break
            const chunk = toByteArray(msg.audio_base64)
            const samples = voice(new Int16Array(chunk.buffer))
            timeline.append(samples)
            output.playAudioChunk(fromByteArray(chunk)).catch(() => finish(true))
          }
        }
      } catch {
        finish(true)
      }
    }
  }
  void connect().catch(() => finish(true))
  return () => finish()
}
