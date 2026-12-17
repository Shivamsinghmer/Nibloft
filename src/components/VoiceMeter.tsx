import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import { voiceFrame } from '../services/articulation'
import { Icon, Tap, useTheme } from '../ui'

// Short history of the companion's actual playback, never microphone input.
export function VoiceMeter({ who, stop, inline }: { who: number; stop?: () => void; inline?: boolean }) {
  const { t, still } = useTheme()
  const [bars, show] = useState<number[]>([])
  useEffect(() => {
    let history: number[] = []
    const timer = setInterval(
      () => {
        const sample = voiceFrame(who, Date.now())
        if ('motion' in sample) {
          history = [...history.slice(-8), sample.open]
          show(history)
        } else if (history.length) {
          history = []
          show([])
        }
      },
      still ? 240 : 75,
    )
    return () => clearInterval(timer)
  }, [who, still])
  if (!bars.length) return null
  const waveform = (
    <View
      style={{
        flexDirection: 'row',
        gap: 3,
        alignItems: 'center',
        height: 24,
        width: 51,
        justifyContent: 'center',
      }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <View
          key={i}
          style={{
            width: 3,
            borderRadius: 2,
            height: 4 + 18 * (still ? [0.11, 0.35, 0.5, 0.93, 0.6, 0.34, 0.78, 0.48, 0.15][i] : bars[i] || 0),
            backgroundColor: 'white',
          }}
        />
      ))}
    </View>
  )
  if (!stop) return waveform
  return (
    <Tap
      label={t('Stop')}
      onPress={stop}
      style={{
        ...(inline
          ? { alignSelf: 'center' as const, marginBottom: 6 }
          : { position: 'absolute' as const, bottom: 9, end: 9 }),
        borderRadius: 22,
        padding: 8,
        backgroundColor: '#211342DD',
      }}
    >
      {waveform}
      <Icon n="stop" color="white" size={18} />
    </Tap>
  )
}
