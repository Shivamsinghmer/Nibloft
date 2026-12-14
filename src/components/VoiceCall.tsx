import { VoiceMeter } from './VoiceMeter'
import React, { useEffect, useRef, useState } from 'react'
import { Alert, AppState, ImageBackground, Keyboard, Modal, View } from 'react-native'
import { intentOf, conversationMotion } from '../model'
import { useSession } from '../hooks/useSession'
import { microphoneReady } from '../services/microphone'
import { canCall, startCall, type CallPhase } from '../services/call'
import { Icon, Mascot, Tap, Txt, purple, rooms, sub } from '../ui'

const labels = {
  en: [
    'Call',
    'Your microphone streams live to Sarvam. Sarvam may retain audio and transcripts. No chat history is shared. Calls end after 3 minutes.',
    'Connecting…',
    'Listening',
    'Speaking',
    'End call',
  ],
  hi: [
    'कॉल',
    'आपकी आवाज़ सीधे Sarvam को भेजी जाएगी। Sarvam आवाज़ और बातचीत का टेक्स्ट रख सकता है। पिछली चैट नहीं भेजी जाएगी। कॉल 3 मिनट बाद बंद हो जाएगी।',
    'जुड़ रहे हैं…',
    'सुन रहा है',
    'बोल रहा है',
    'कॉल बंद करें',
  ],
  mix: [
    'Call',
    'Aapki voice live Sarvam ko jayegi. Sarvam audio aur transcript rakh sakta hai. Purani chat share nahi hogi. Call 3 minute mein band ho jayegi.',
    'Connect ho raha hai…',
    'Sun raha hai',
    'Bol raha hai',
    'Call band karein',
  ],
}
export function VoiceCall({ disabled }: { disabled: boolean }) {
  const { name, who, level, language, stop, t, live, open, match } = useSession()
  const code = language[0]
  const [call, info, connecting, listening, speaking, hangup] =
    labels[code === 'hi-IN' ? 'hi' : code === 'hinglish' ? 'mix' : 'en']
  const [phase, setPhase] = useState<CallPhase | null>(null)
  const [expression, express] = useState(1)
  const [seconds, setSeconds] = useState(0)
  const active = useRef<null | (() => void)>(null)
  const mounted = useRef(false)
  const requesting = useRef(false)
  useEffect(() => {
    if (!canCall) return
    mounted.current = true
    const watcher = AppState.addEventListener('change', (value) => {
      if (value === 'background') active.current?.()
    })
    return () => {
      mounted.current = false
      watcher.remove()
      active.current?.()
    }
  }, [who])
  const running = phase !== null
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [running])
  async function begin() {
    if (active.current || requesting.current || !mounted.current || AppState.currentState !== 'active') return
    Keyboard.dismiss()
    stop()
    requesting.current = true
    const ready = await microphoneReady().catch(() => false)
    requesting.current = false
    if (!mounted.current || AppState.currentState !== 'active') return
    if (!ready) return Alert.alert(t('Microphone access was declined. You can still type in Chat.'))
    setSeconds(0)
    express(1)
    setPhase('connecting')
    active.current = startCall(
      { who, level, language: code },
      setPhase,
      (failed) => {
        active.current = null
        if (!mounted.current) return
        setPhase(null)
        if (failed) Alert.alert(t('Voice unavailable'))
      },
      (text) => {
        if (!mounted.current) return
        express(text ? conversationMotion(intentOf(text, match), false, text) : 2)
      },
    )
  }
  if (!canCall) return null
  return (
    <>
      <Tap
        disabled={disabled}
        label={call + ' · ' + name}
        onPress={() =>
          !live
            ? open('live')
            : Alert.alert(name + ' · Sarvam', info, [
                { text: t('Cancel'), style: 'cancel' },
                { text: call, onPress: begin },
              ])
        }
        style={{
          backgroundColor: '#ECE6FF',
          borderRadius: 22,
          height: 44,
          justifyContent: 'center',
          paddingHorizontal: 15,
          marginEnd: 6,
        }}
      >
        <Txt size={15} color={purple} font="Bold">
          {call}
        </Txt>
      </Tap>
      <Modal visible={running} animationType="fade" onRequestClose={() => active.current?.()}>
        <View
          style={{
            flex: 1,
            backgroundColor: '#FAF8FF',
            padding: 24,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
          }}
        >
          <Txt size={34} font="Round">
            {name}
          </Txt>
          <Txt size={15} color={sub}>
            Sarvam · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </Txt>
          <ImageBackground
            imageStyle={{ width: '100%', height: '100%' }}
            source={rooms[who]}
            style={{
              width: '100%',
              height: '44%',
              maxWidth: 400,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 40,
              overflow: 'hidden',
            }}
          >
            <Mascot
              model
              who={who}
              size={245}
              motion={phase === 'speaking' || expression === 3 || expression === 6 ? expression : 2}
              beat={phase === 'speaking' ? 1 : 0}
            />
            {running && (
              <View
                style={{
                  position: 'absolute',
                  bottom: 9,
                  backgroundColor: '#211342D9',
                  padding: 7,
                  borderRadius: 18,
                }}
              >
                <VoiceMeter who={who} />
              </View>
            )}
          </ImageBackground>
          <Txt font="Bold" color={purple} accessibilityLiveRegion="polite">
            {phase === 'connecting' ? connecting : phase === 'speaking' ? speaking : listening}
          </Txt>
          <Tap
            onPress={() => active.current?.()}
            label={hangup}
            style={{
              backgroundColor: '#B52248',
              paddingHorizontal: 26,
              borderRadius: 35,
              height: 58,
              justifyContent: 'center',
            }}
          >
            <Icon n="stop" color="white" />
            <Txt font="Bold" color="white" style={{ marginStart: 9 }}>
              {hangup}
            </Txt>
          </Tap>
        </View>
      </Modal>
    </>
  )
}
