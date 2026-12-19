import { RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio'
import { File } from 'expo-file-system'
import { useEffect, useRef, useState } from 'react'
import { Alert } from '../services/dialogs'
import { ActivityIndicator, AppState, Keyboard, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { transcribe } from '../services/api'
import { microphoneReady } from '../services/microphone'
import { Round, Txt, purple } from '../ui'

function erase(uri: string | null) {
  try {
    if (uri) {
      const file = new File(uri)
      if (file.exists) file.delete()
    }
  } catch {
    /* Recording cache may already have been cleared. */
  }
}

// Capture one short turn. Nothing is uploaded until the user confirms sending the clip.
// The returned transcript is editable and is never submitted to chat automatically.
export function VoiceInput({ disabled, onBusy }: { disabled: boolean; onBusy: (v: boolean) => void }) {
  const { who, level, language, t, write, stop } = useSession()
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 })
  const [phase, setPhase] = useState<'ready' | 'preparing' | 'recording' | 'review' | 'sending'>('ready')
  useEffect(() => {
    onBusy(phase !== 'ready')
  }, [phase, onBusy])
  const [seconds, setSeconds] = useState(0)
  const active = useRef<AbortController | null>(null)
  const recording = useRef(false)
  const requesting = useRef(false)
  const captured = useRef<string | null>(null)
  const mounted = useRef(true)
  const interval = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  async function release() {
    if (recording.current) {
      recording.current = false
      try {
        await recorder.stop()
      } finally {
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {})
      }
    }
  }
  async function cancel() {
    if (!active.current) return
    clearInterval(interval.current)
    active.current.abort()
    active.current = null
    if (mounted.current) setPhase('preparing')
    await release().catch(() => {})
    erase(captured.current)
    captured.current = null
    if (mounted.current) setPhase('ready')
  }
  useEffect(() => {
    mounted.current = true
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') void cancel()
    })
    return () => {
      mounted.current = false
      onBusy(false)
      sub.remove()
      void cancel()
    }
  }, [])
  async function finish(job: AbortController) {
    if (job !== active.current || !recording.current) return
    clearInterval(interval.current)
    setPhase('preparing')
    try {
      await release()
      if (active.current !== job) {
        erase(recorder.uri)
        return
      }
      if (!recorder.uri) throw Error('empty')
      captured.current = recorder.uri
      setPhase('review')
    } catch {
      if (active.current === job) {
        void cancel()
        Alert.alert(t('Voice unavailable'))
      }
    }
  }
  async function start() {
    if (active.current || !mounted.current || requesting.current) return
    Keyboard.dismiss()
    requesting.current = true
    const ready = await microphoneReady().catch(() => false)
    requesting.current = false
    if (!mounted.current || AppState.currentState !== 'active') return
    if (!ready) return Alert.alert(t('Microphone access was declined. You can still type in Chat.'))
    const job = new AbortController()
    active.current = job
    stop()
    setPhase('preparing')
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      if (active.current !== job) {
        await setAudioModeAsync({ allowsRecording: false })
        return
      }
      await recorder.prepareToRecordAsync()
      recording.current = true
      if (active.current !== job) {
        await release()
        erase(recorder.uri)
        return
      }
      captured.current = recorder.uri
      recorder.record({ forDuration: 32 })
      const began = Date.now()
      setSeconds(0)
      setPhase('recording')
      interval.current = setInterval(() => {
        if (active.current !== job) return
        const elapsed = Math.floor((Date.now() - began) / 1000)
        setSeconds(elapsed)
        if (elapsed >= 30) void finish(job)
      }, 500)
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {})
      if (active.current === job) {
        void cancel()
        Alert.alert(t('Voice unavailable'))
      }
    }
  }
  async function submit() {
    const job = active.current
    if (!job || !captured.current) return
    setPhase('sending')
    const timer = setTimeout(() => job.abort(), 25000)
    try {
      const clip = await new File(captured.current).bytes()
      if (active.current !== job) return
      const text = await transcribe(
        { who, level, language: language[0] },
        new Uint8Array(clip).buffer,
        job.signal,
      )
      if (active.current === job && !job.signal.aborted)
        write((current) => [current.trimEnd(), text].filter(Boolean).join(' ').slice(0, 700))
    } catch (error) {
      if (active.current === job)
        Alert.alert(
          t(
            error instanceof Error && error.message === 'credits'
              ? 'Voice allowance used'
              : 'Unable to transcribe. Check the connection or try again.',
          ),
        )
    } finally {
      clearTimeout(timer)
      if (active.current === job) void cancel()
    }
  }
  if (phase === 'ready')
    return (
      <Round
        icon="mic"
        active
        disabled={disabled}
        label={t('Start voice')}
        onPress={() =>
          Alert.alert(
            t('Start voice'),
            t(
              'Start voice sends microphone audio to {provider}. Review the transcript before chat. Replies play aloud.',
            ).replace('{provider}', language[0] === 'en-IN' ? 'the AI transcription service' : 'AI'),
            [
              { text: t('Cancel'), style: 'cancel' },
              { text: t('Start voice'), onPress: start },
            ],
          )
        }
      />
    )
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#F0E9FF',
        padding: 5,
        borderRadius: 25,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        justifyContent: 'space-between',
      }}
    >
      <Round icon="close" label={t('Cancel')} onPress={() => void cancel()} />
      {phase === 'recording' ? (
        <>
          <Txt numberOfLines={1} style={{ flex: 1 }} font="Bold" color={purple}>
            {t('I’m listening…')}{' '}
          </Txt>
          <Txt size={13} font="Bold" color={purple}>
            {seconds}s
          </Txt>
          <Round
            icon="stop"
            label={t('Stop')}
            active
            onPress={() => {
              if (active.current) void finish(active.current)
            }}
          />
        </>
      ) : phase === 'review' ? (
        <>
          <Txt style={{ flex: 1 }} size={14} font="Bold">
            {t('Review transcript')}
          </Txt>
          <Round icon="send" label={t('Review transcript')} active onPress={submit} />
        </>
      ) : (
        <ActivityIndicator color={purple} />
      )}
    </View>
  )
}
