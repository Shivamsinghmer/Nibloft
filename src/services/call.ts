import { unsafeReply } from '../../supabase/functions/_shared/guardrails.ts'
import { callerTurns } from './callActions'
import { animateVoice, callTimeline } from './articulation'
import { fromByteArray, toByteArray } from 'base64-js'
import { characterVoice } from './characterVoice'
import { NativeModules, NativeEventEmitter, Platform } from 'react-native'
import { agentSession, ask, synthesize, type Identity } from './api'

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
  onTurn: (text: string) => boolean,
  reviewing: () => boolean,
  memory?: {
    context: () => string[]
    pending: (value: boolean) => void
    failed: () => void
    onReply: (text: string) => void
  },
) {
  const nextTranscript = callerTurns()
  let suppressReply = false
  const controller = new AbortController()
  let response: AbortController | undefined
  let history: string[] = []
  function cancelResponse() {
    if (response) {
      response.abort()
      response = undefined
      memory?.pending(false)
    }
  }
  // The live agent's greeting is not reliable conversation history. For
  // resumed calls, supply the approved note explicitly on each text turn,
  // keeping Sarvam's audio capture, interruption events and native playback.
  async function respond(text: string, excerpts: string[]) {
    const turn = new AbortController()
    response = turn
    memory?.pending(true)
    const timer = setTimeout(() => turn.abort(), 24000)
    const valid = () => response === turn && !signal.aborted && !reviewing() && !!memory?.context().length
    try {
      const reply = await ask(identity, text, history, false, 'Sarvam', turn.signal, excerpts)
      if (!valid()) return
      if (unsafeReply(reply)) throw Error('guardrail')
      const { pcm, rate } = await synthesize(identity, reply, 'Sarvam', turn.signal)
      if (!valid()) return
      if (rate !== 24000 || pcm.byteLength % 2 || pcm.byteLength < 6 || pcm.byteLength > 7990000)
        throw Error('audio')
      const raw = new Int16Array(pcm)
      const samples = new Int16Array(Math.floor((raw.length * 2) / 3) + 1600)
      for (let i = 0; i < samples.length - 1600; i++) {
        const j = Math.floor(i * 1.5)
        samples[i] = i % 2 ? (raw[j] + raw[j + 1]) / 2 : raw[j]
      }
      timeline.append(voice(samples))
      // Keep 4–24 buffers within the native queue's limits.
      const size = Math.max(
        1,
        Math.ceil(samples.length / Math.min(24, Math.max(4, Math.ceil(samples.length / 3200)))),
      )
      const bytes = new Uint8Array(samples.buffer)
      for (let i = 0; i < bytes.length; i += size * 2) {
        if (!valid()) return
        await output.playAudioChunk(fromByteArray(bytes.subarray(i, i + size * 2)))
      }
      if (!valid()) return
      history = [...history, text, reply].slice(-10)
      memory?.onReply(reply)
    } catch {
      if (valid()) memory?.failed()
    } finally {
      clearTimeout(timer)
      if (response === turn) {
        response = undefined
        memory?.pending(false)
      }
    }
  }
  const { signal } = controller
  let socket: WebSocket | undefined
  let subscription: { remove: () => void } | undefined
  let clock: ReturnType<typeof setInterval> | undefined
  let timeline = callTimeline()
  let polling = false,
    lastVoice = 0,
    speaking = false
  const track = () => animateVoice(identity.who, (now) => timeline.read(now))
  let releaseFace = track()
  let wasReviewing = false
  async function samplePlayback() {
    if (polling || signal.aborted) return
    const paused = reviewing()
    if (paused !== wasReviewing) {
      wasReviewing = paused
      if (paused) {
        cancelResponse()
        if (ready) interrupt()
      } else {
        // A local read-aloud preview may have temporarily owned the face.
        releaseFace()
        releaseFace = track()
      }
    }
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
  function interrupt() {
    lastVoice = 0
    speaking = false
    timeline = callTimeline()
    voice = characterVoice(identity.who, 16000)
    output.interrupt().catch(() => finish(true))
    state('listening')
  }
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
    cancelResponse()
    history = []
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
      send('action.interaction_start', {
        initial_language_name: info.language,
      })
      subscription = new NativeEventEmitter(input).addListener('onAudioData', ({ audioData }) => {
        if (signal.aborted) return
        // Preserve the call clock with zero PCM while a private sheet is open.
        const audio = reviewing() ? fromByteArray(new Uint8Array(toByteArray(audioData).length)) : audioData
        send('media.audio_chunk', { audio_base64: audio, format: 'audio/wav', sample_rate: 16000 })
      })
      input.startRecordingWithAEC().catch(() => finish(true))
    }
    ws.onmessage = ({ data }) => {
      if (signal.aborted) return
      lastAudio = Date.now()
      try {
        if (typeof data !== 'string' || data.length > 1024 * 1024) return finish(true)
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
          case 'server.event.transcription': {
            if (
              msg.role === 'bot' &&
              !suppressReply &&
              !reviewing() &&
              msg.is_final !== false &&
              msg.partial !== true &&
              msg.final !== false &&
              typeof msg.content === 'string'
            ) {
              if (unsafeReply(msg.content)) {
                suppressReply = true
                interrupt()
              }
              memory?.onReply(msg.content)
            }
            const text = nextTranscript(msg, Date.now())
            if (text && !reviewing()) {
              // A handled tool replaces the remote conversational response for this turn.
              cancelResponse()
              const handled = onTurn(text)
              const excerpts = handled ? [] : (memory?.context() ?? [])
              if (!handled && !excerpts.length) history = []
              suppressReply = handled || !!excerpts.length
              if (suppressReply) interrupt()
              if (excerpts.length) void respond(text, excerpts)
            }
            break
          }
          case 'server.event.user_speech_start':
          case 'server.event.user_interrupt':
            if (!reviewing()) {
              cancelResponse()
              suppressReply = false
              onTurn('')
            }
            if (msg.type === 'server.event.user_interrupt') interrupt()
            break
          case 'server.action.interaction_end':
            finish()
            break
          case 'server.media.audio_chunk': {
            // Sarvam sends 8 kHz silence before negotiating 16 kHz PCM.
            if (suppressReply || reviewing() || msg.sample_rate !== 16000 || !msg.audio_base64) break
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
