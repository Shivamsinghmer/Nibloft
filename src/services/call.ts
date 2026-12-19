import greetings from '../data/call-greetings.json' with { type: 'json' }
import lines from '../data/call-lines.json' with { type: 'json' }
import { unsafeReply } from '../../supabase/functions/_shared/guardrails.ts'
import { callCapture, stopPhrase, shortTurn } from './callCapture'
import { animateVoice, callTimeline } from './articulation'
import { fromByteArray, toByteArray } from 'base64-js'
import { characterVoice } from './characterVoice'
import { NativeModules, NativeEventEmitter, Platform } from 'react-native'
import { callResampler, readCall, readFrames, trimStart } from './callStream'
import { liveInput } from './liveInput'
import { api, liveSocket, hosted, callStream, transcribe, ask, synthesize, type Identity } from './api'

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
  ended: (failed: boolean, limitReached: boolean, exhausted?: boolean) => void,
  onTurn: (text: string) => boolean,
  reviewing: () => boolean,
  memory?: {
    // Only one answer to a visible clarification, never an approval.
    transport?: typeof fetch
    answering?: () => boolean
    context: () => string[]
    pending: (value: boolean) => void
    failed: () => void
    onReply: (text: string) => void
  },
) {
  let recognition: AbortController | undefined
  let hearing = false
  let muted = false
  let changingMic = false
  // Device-only aggregate timing. No audio or text enters the diagnostic log.
  let lastEnd = 0
  function timing(
    event:
      | 'reply'
      | 'interrupt'
      | 'recognition'
      | 'socket'
      | 'http'
      | 'routed'
      | 'stop'
      | 'empty'
      | 'superseded'
      | 'recovered'
      | 'failed',
    since: number,
  ) {
    const ms = Date.now() - since
    if (ms >= 0 && ms < 30000) output.reportTiming?.(event, Math.round(ms))
  }
  const language = identity.language === 'auto' ? 'en-IN' : identity.language
  const speaker = { who: identity.who, studio: identity.studio, companion: identity.companion }
  let history: string[] = []
  // Hold one checked conversational request until its first playable audio.
  // Actions, clarification answers and approval prompts never enter this slot.
  let unanswered: { text: string; end: number; recovered: boolean } | undefined
  const relay =
    memory?.transport && hosted
      ? liveInput(
          () => liveSocket({ ...identity, language }),
          () => {
            if (reviewing() || memory.context().length) return
            if (!unanswered) return { ...speaker, history }
            if (!unanswered.recovered && Date.now() - unanswered.end < 6000)
              return { ...speaker, history, prefix: unanswered.text }
          },
          () => finish(false, false, true),
        )
      : undefined
  const controller = new AbortController()
  let response: AbortController | undefined
  let lastConnection = 0
  let warming = false
  // After an idle gap, overlap DNS/TLS with the caller's speech.
  // This endpoint takes neither audio nor credentials.
  function warmConnection() {
    if (!memory?.transport || !hosted || signal.aborted || warming || Date.now() - lastConnection < 2800)
      return
    warming = true
    lastConnection = Date.now()
    void memory
      .transport(api + '/ready', { signal, credentials: 'omit' })
      .then((r) => r.text())
      .catch(() => {})
      .finally(() => {
        warming = false
      })
  }
  function cancelResponse() {
    if (response) {
      response.abort()
      response = undefined
      memory?.pending(false)
    }
  }
  // Play speech only after local transcript checks and tool routing.
  async function respond(
    text: string,
    excerpts: string[],
    line?: { signal: AbortSignal; review: boolean },
    recovered = false,
  ) {
    const turn = new AbortController()
    response = turn
    memory?.pending(true)
    const timer = setTimeout(() => turn.abort(), line ? 24000 : 10000)
    const valid = () =>
      response === turn &&
      !signal.aborted &&
      (line ? !line.signal.aborted && reviewing() === line.review : !reviewing())
    try {
      const kind = !line && !excerpts.length && shortTurn(text, history.length === 0)
      const local =
        kind && (greetings as Record<string, (typeof greetings)['en-IN']>)[language]?.[kind]?.[identity.who]
      unanswered =
        !line && !local && !excerpts.length && lastEnd ? { text, end: lastEnd, recovered } : undefined
      if (!line && !local && memory?.transport) {
        let buffers = 0
        let path: 'socket' | 'http' = 'socket'
        let direct = false
        const push = async (chunk: Int16Array, studio = direct) => {
          if (!valid()) throw Error('stale')
          if (!buffers && lastEnd) timing(path, lastEnd)
          direct = studio
          const voiced = studio ? chunk : voice(chunk)
          const pcm = buffers ? voiced : trimStart(voiced)
          timeline.append(pcm)
          await output.playAudioChunk(
            fromByteArray(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)),
          )
          if (++buffers === 2 && valid()) {
            unanswered = undefined
            memory.pending(false)
          }
        }
        const prepared = !excerpts.length && relay?.audio()
        let reply: string | undefined
        if (prepared) {
          const cancel = () => prepared.fail()
          turn.signal.addEventListener('abort', cancel, { once: true })
          try {
            reply = await readFrames(prepared, valid, push)
          } catch {
            // Never replay a sentence after the caller has heard part of it.
            if (buffers >= 2 || !valid() || turn.signal.aborted) throw Error('interrupted')
            if (buffers) {
              interrupt()
              buffers = 0
            }
            relay?.discard()
          } finally {
            turn.signal.removeEventListener('abort', cancel)
          }
        }
        if (!reply) {
          if (!valid()) throw Error('interrupted')
          path = 'http'
          const stream = await callStream(
            { ...identity, session: relay?.session() },
            text,
            history,
            excerpts,
            turn.signal,
            memory.transport,
          )
          lastConnection = Date.now()
          reply = await readCall(stream, valid, push)
        }
        await push(new Int16Array(1600))
        if (!valid()) return
        history = [...history, text, reply].slice(-10)
        memory.onReply(reply)
        return
      }
      const full = local
        ? local[0]
        : line
          ? text
          : await ask(
              { ...identity, session: relay?.session() },
              text,
              history,
              false,
              'Sarvam',
              turn.signal,
              excerpts,
              true,
            )
      if (!valid()) return
      if (unsafeReply(full)) throw Error('guardrail')
      // Leave room for the caller. Drop an unsolicited follow-up question.
      const reply = local || line ? full : full.replace(/([.!।])\s+[^.!?।]+\?$/u, '$1')
      const speechIdentity = {
        session: relay?.session(),
        ...identity,
        language: identity.language === 'auto' && /[\u0900-\u097f]/.test(reply) ? 'hi-IN' : language,
      }
      const clip =
        !identity.studio &&
        (local ? local[1] : line && (lines as Record<string, string[]>)[reply]?.[identity.who])
      const { pcm, rate, studio } = clip
        ? { pcm: toByteArray(clip).buffer, rate: 16000, studio: false }
        : await synthesize(speechIdentity, reply, 'Sarvam', turn.signal)
      if (!valid()) return
      if ((!clip && rate !== 24000) || pcm.byteLength % 2 || pcm.byteLength < 6 || pcm.byteLength > 7990000)
        throw Error('audio')
      const raw = new Int16Array(pcm)
      const converted = clip ? raw : callResampler()(raw)
      const samples = new Int16Array(converted.length + 1600)
      samples.set(converted)
      timeline.append(studio ? samples : voice(samples))
      unanswered = undefined
      // Split complete offline clips and fixed prompts into short buffers.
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
      if (line) return Math.ceil(samples.length / 16)
      history = [...history, text, reply].slice(-10)
      memory?.onReply(reply)
    } catch (error) {
      if (valid() && error instanceof Error && error.message === 'credits') {
        finish(false, false, true)
        return
      }
      if (valid()) {
        if (lastEnd) timing('failed', lastEnd)
        unanswered = undefined
        interrupt()
        memory?.failed()
      }
    } finally {
      clearTimeout(timer)
      if (response === turn) {
        response = undefined
        memory?.pending(false)
      }
    }
  }
  const { signal } = controller
  let subscription: { remove: () => void } | undefined
  let clock: ReturnType<typeof setInterval> | undefined
  let timeline = callTimeline()
  let polling = false,
    lastVoice = 0,
    speaking = false
  const track = () => animateVoice(identity.who, (now) => timeline.read(now))
  let releaseFace = track()
  let wasReviewing = false
  function cancelRecognition() {
    relay?.cancel()
    if (recognition) {
      recognition.abort()
      recognition = undefined
      memory?.pending(false)
    }
    hearing = false
  }
  let wasAnswering = false
  function syncReview() {
    const answering = !!memory?.answering?.()
    if (reviewing() !== wasReviewing || answering !== wasAnswering) {
      unanswered = undefined
      wasAnswering = answering
      capture.reset()
      cancelRecognition()
    }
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
  }
  async function samplePlayback() {
    if (polling || signal.aborted) return
    syncReview()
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
      if (timeline.read(now).open > 0.04) {
        if (lastEnd) {
          timing('reply', lastEnd)
          lastEnd = 0
        }
        lastVoice = now
      }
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
  function interrupt(startedAt = 0) {
    const cut = !!startedAt && speaking
    lastVoice = 0
    speaking = false
    timeline = callTimeline()
    voice = characterVoice(identity.who, 16000)
    output
      .interrupt()
      .then(() => {
        if (cut) timing('interrupt', startedAt)
      })
      .catch(() => finish(true))
    state('listening')
  }
  // Use the live PCM queue and the same face/voice effects as the call.
  // Lines are fixed UI prompts or verified outcomes, never provider content.
  async function speak(text: string, abort: AbortSignal, review = false) {
    if (
      !ready ||
      signal.aborted ||
      abort.aborted ||
      !text ||
      reviewing() !== review ||
      hearing ||
      !!recognition
    )
      return
    syncReview()
    cancelResponse()
    interrupt()
    const owner = timeline
    const stop = () => {
      if (signal.aborted || owner !== timeline) return
      cancelResponse()
      interrupt()
    }
    abort.addEventListener('abort', stop, { once: true })
    try {
      const duration = await respond(text, [], { signal: abort, review })
      if (!duration || owner !== timeline || signal.aborted || abort.aborted) return
      // Let the native buffer drain before accepting a clarification answer.
      if (review)
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer)
            abort.removeEventListener('abort', done)
            signal.removeEventListener('abort', done)
            resolve()
          }
          const timer = setTimeout(done, duration + 120)
          abort.addEventListener('abort', done, { once: true })
          signal.addEventListener('abort', done, { once: true })
        })
      return owner === timeline && !signal.aborted && !abort.aborted && reviewing() === review
    } finally {
      abort.removeEventListener('abort', stop)
    }
  }
  let ready = false
  let opened = false
  const timeout = setTimeout(() => finish(true), 12000)
  const limit = setTimeout(() => finish(false, true), 180000)
  function hush(startedAt = 0) {
    if (signal.aborted || !ready) return
    if (!startedAt || speaking) unanswered = undefined
    cancelResponse()
    interrupt(startedAt)
  }
  async function listen(wav: ArrayBuffer, voicedMs: number) {
    const answer = reviewing()
    if (signal.aborted || (answer && !memory?.answering?.())) return
    hearing = false
    const job = new AbortController()
    recognition = job
    memory?.pending(true)
    const timer = setTimeout(() => job.abort(), 12000)
    const valid = () =>
      recognition === job && !signal.aborted && reviewing() === answer && (!answer || memory?.answering?.())
    try {
      const fast = await relay?.finish()
      if (!valid() || job.signal.aborted) return
      // An accidental sound may have cancelled a valid question before
      // playback. Recover it once, without re-entering the action handler.
      if (fast === '' && (relay?.blocked() || unanswered || voicedMs < 360)) {
        const earlier = unanswered
        unanswered = undefined
        if (lastEnd) timing('empty', lastEnd)
        if (
          earlier &&
          !earlier.recovered &&
          !answer &&
          !relay?.blocked() &&
          Date.now() - earlier.end < 5000
        ) {
          lastEnd = earlier.end
          timing('recovered', lastEnd)
          void respond(earlier.text, [], undefined, true)
          return
        }
        lastEnd = 0
        return
      }
      // A genuinely voiced clip with an empty final gets the same bounded
      // fallback as a dropped socket. A blocked transcript never retries.
      const text =
        fast ||
        (await transcribe({ ...identity, language, session: relay?.session() }, wav, job.signal, true))
      if (!valid() || job.signal.aborted) return
      if (lastEnd) timing('recognition', lastEnd)
      const prior = unanswered
      unanswered = undefined
      if (answer) {
        timing('routed', lastEnd)
        onTurn(text)
        return
      }
      if (stopPhrase(text)) {
        timing('stop', lastEnd)
        relay?.discard()
        lastEnd = 0
        return
      }
      if (onTurn(text)) {
        timing('routed', lastEnd)
        relay?.discard()
        return
      }
      if (!signal.aborted && !reviewing()) {
        // When the speaker adds detail before the first reply, keep the
        // original question. Only the new final transcript can propose tools.
        const continuation =
          prior &&
          lastEnd - prior.end < 6000 &&
          !prior.recovered &&
          prior.text.length + text.length < 700 &&
          prior.text.toLowerCase() !== text.toLowerCase() &&
          !/^(?:never mind|nevermind|forget (?:it|that)|instead|no[, ])\b/i.test(text)
        // Ignore speculative audio if the caller changed course. The action
        // router above only sees the latest independently checked transcript.
        if (prior && !continuation) relay?.discard()
        void respond(continuation ? prior.text + ' ' + text : text, memory?.context() ?? [])
      }
    } catch (error) {
      if (valid() && error instanceof Error && error.message === 'credits') return finish(false, false, true)
      if (valid()) {
        unanswered = undefined
        if (lastEnd) timing('failed', lastEnd)
        memory?.failed()
      }
    } finally {
      clearTimeout(timer)
      if (recognition === job) {
        recognition = undefined
        if (!response) memory?.pending(false)
      }
    }
  }
  const capture = callCapture(
    (detectedAfterMs) => {
      const startedAt = Date.now() - detectedAfterMs
      if (lastEnd && (response || recognition)) timing('superseded', lastEnd)
      lastEnd = 0
      cancelRecognition()
      hearing = true
      relay?.begin()
      if (!reviewing()) warmConnection()
      hush(startedAt)
      if (!reviewing()) onTurn('')
    },
    (wav, quietMs, voicedMs) => {
      lastEnd = Date.now() - quietMs
      void listen(wav, voicedMs)
    },
    () => {
      unanswered = undefined
      hearing = false
      relay?.cancel()
      memory?.failed()
    },
    relay?.write,
    relay,
  )
  // Gate the bridge immediately, then release Android's recorder. Keep the
  // speaker, history and responses to completed turns alive while muted.
  async function setMuted(next: boolean) {
    if (!ready || signal.aborted || changingMic || next === muted) return muted
    changingMic = true
    muted = true
    capture.reset()
    if (hearing) {
      unanswered = undefined
      cancelRecognition()
    }
    try {
      if (next) await input.stopRecordingWithAEC()
      else await input.startRecordingWithAEC()
      if (!signal.aborted) muted = next
    } catch {
      // Never report a working microphone toggle after a native failure.
      finish(true)
    } finally {
      changingMic = false
    }
    return muted
  }
  function finish(failed = false, limitReached = false, exhausted = false) {
    if (signal.aborted) return
    controller.abort()
    relay?.close()
    cancelResponse()
    history = []
    unanswered = undefined
    clearTimeout(timeout)
    clearTimeout(limit)
    clearInterval(clock)
    releaseFace()
    capture.reset()
    cancelRecognition()
    subscription?.remove()
    if (opened) {
      released = (async () => {
        await input.stopRecordingWithAEC().catch(() => {})
        await output.stopPlayback().catch(() => {})
        await output.release().catch(() => {})
        await input.resetAudioMode().catch(() => {})
      })()
    }
    ended(failed, limitReached, exhausted)
  }
  async function connect() {
    warmConnection()
    await released
    if (signal.aborted) return
    opened = true
    await input.setVoiceChatMode()
    if (signal.aborted) return
    await output.configureBuffering(2, 0, 3, 256)
    if (signal.aborted) return
    await output.initialize(16000)
    if (signal.aborted) return
    await output.startPlayback()
    if (signal.aborted) return
    clock = setInterval(() => void samplePlayback(), 25)
    subscription = new NativeEventEmitter(input).addListener('onAudioData', ({ audioData }) => {
      if (signal.aborted || !ready || muted) return
      syncReview()
      if (reviewing() && !wasAnswering) return
      const bytes = toByteArray(audioData)
      if (bytes.length % 2 === 0)
        capture.push(
          new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
          speaking,
          !!recognition || !!response,
        )
    })
    await input.startRecordingWithAEC()
    if (signal.aborted) return
    ready = true
    clearTimeout(timeout)
    state('listening')
  }
  void connect().catch(() => finish(true))
  return Object.assign(() => finish(), {
    speak,
    setMuted,
    hush: () => {
      cancelRecognition()
      capture.reset()
      hush()
    },
  })
}
