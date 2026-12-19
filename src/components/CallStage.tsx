import { scrolling, useBoundary } from './Motion'
import React, { useEffect, useRef, useState } from 'react'
import { Animated, Easing, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CallPhase } from '../services/call'
import { Enter, Icon, Mascot, Tap, Txt, ink, line, paper, purple, useTheme } from '../ui'
import { Horizon } from './Horizon'
import { VoiceMeter } from './VoiceMeter'

type Control = {
  label: string
  icon: string
  onPress: () => void
  disabled?: boolean
  tone?: 'muted' | 'active' | 'end'
}
type StageProps = {
  who: number
  name: string
  language: string
  seconds: number
  ending?: string
  phase: CallPhase
  expression: number
  muted: boolean
  micOff: string
  status: string
  pending: boolean
  error: boolean
  paused: boolean
  controls: Control[]
  children?: React.ReactNode
}

// The rings show call state. Only VoiceMeter is driven by actual speech samples.
function Halo({ size, active, speaking }: { size: number; active: boolean; speaking: boolean }) {
  const { still } = useTheme()
  const progress = useRef(new Animated.Value(0)).current
  useEffect(() => {
    progress.setValue(0)
    if (!active || still) return
    const duration = speaking ? 620 : 1450
    const pulse = (toValue: number) =>
      Animated.timing(progress, {
        toValue,
        duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
        isInteraction: false,
      })
    const loop = Animated.loop(Animated.sequence([pulse(1), pulse(0)]))
    loop.start()
    return () => loop.stop()
  }, [progress, active, speaking, still])
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.halo,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: speaking ? '#FFEFBE9C' : '#F5EFFF80',
          transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1.04] }) }],
        },
      ]}
    >
      <View
        style={{
          ...StyleSheet.absoluteFillObject,
          margin: size * 0.058,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: '#FFFFFF2F',
          backgroundColor: '#E8DDFF19',
        }}
      />
    </Animated.View>
  )
}
function ControlButton({ label, icon, tone, disabled, onPress }: Control) {
  const end = tone === 'end'
  const bg = end ? '#C62E53' : tone === 'muted' ? '#FFE1E8' : tone === 'active' ? purple : '#EDEAF9'
  return (
    <Tap label={label} disabled={disabled} onPress={onPress} style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: 'center', gap: 8 }}>
        <Enter key={icon} kind="swap" style={[styles.button, { backgroundColor: bg }]}>
          <Icon
            n={icon}
            size={25}
            color={end || tone === 'active' ? 'white' : tone === 'muted' ? '#A32142' : ink}
          />
        </Enter>
        <Txt font="Bold" color={end ? '#AB2341' : ink} size={13} center>
          {label}
        </Txt>
      </View>
    </Tap>
  )
}
export function CallStage({
  who,
  name,
  language,
  seconds,
  ending,
  phase,
  expression,
  muted,
  micOff,
  status,
  pending,
  error,
  paused,
  controls,
  children,
}: StageProps) {
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const [space, measure] = useState(0)
  const speaking = phase === 'speaking'
  const connecting = phase === 'connecting'
  const accent = error
    ? '#FFADC0'
    : pending || connecting
      ? '#FFE097'
      : speaking
        ? '#E8D7FF'
        : muted
          ? '#FFAAB9'
          : '#78F2CB'
  const compact = height < 710
  const size = Math.min(width * 0.89, space, 390)
  const resize = useBoundary(size, 56)
  return (
    <View style={{ flex: 1, backgroundColor: '#211D42' }}>
      <Horizon who={who} tall />
      <View style={[styles.top, { paddingTop: inset.top + 12 }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt color="white" font="Bold" size={25}>
            {name}
          </Txt>
          <Txt size={14} color="#DED9FA">
            {language}
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          {ending && (
            <Txt accessibilityLiveRegion="polite" color="#FFE097" size={13} font="Bold">
              {ending}
            </Txt>
          )}
          <View style={styles.clock}>
            <Icon n="clock" color="#E9E7FF" size={17} />
            <Txt
              color="white"
              size={16}
              font="Bold"
              style={{ fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}
            >
              {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')} /
              3:00
            </Txt>
          </View>
        </View>
      </View>
      <View style={styles.stage} onLayout={(e) => measure(e.nativeEvent.layout.height)}>
        <Halo size={size} active={!paused && !error && (speaking || !muted)} speaking={speaking} />
        {/* Hold the GL surface steady while the result tray changes height. */}
        {size > 0 && (
          <Animated.View
            style={{
              position: 'absolute',
              width: 340,
              height: 340,
              transform: [{ scale: Animated.divide(Animated.add(resize, size), 340) }],
            }}
            collapsable={false}
          >
            <Mascot
              model
              who={who}
              size={340}
              motion={pending ? 5 : speaking || expression === 3 || expression === 6 ? expression : 2}
              beat={speaking ? 1 : 0}
            />
          </Animated.View>
        )}
      </View>
      <View style={[styles.status, { marginVertical: compact ? 10 : 20 }]}>
        <Enter key={status} kind="fade" style={{ flexShrink: 1 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 9 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: accent }} />
            <Txt
              center
              accessibilityLiveRegion="polite"
              font="Bold"
              size={16}
              color="white"
              style={{ flexShrink: 1 }}
            >
              {status}
            </Txt>
            {speaking && <VoiceMeter who={who} />}
          </View>
        </Enter>
        {muted && status !== micOff && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon n="micOff" size={16} color="#FFB8C4" />
            <Txt color="#FFC5D1" size={13}>
              {micOff}
            </Txt>
          </View>
        )}
      </View>
      <View style={[styles.dock, { paddingBottom: Math.max(16, inset.bottom + 8) }]}>
        {children && (
          <ScrollView
            {...scrolling}
            style={{ maxHeight: height * 0.24, width: '100%', maxWidth: 520 }}
            contentContainerStyle={styles.results}
          >
            {children}
          </ScrollView>
        )}
        <View style={[styles.controls, { paddingTop: compact ? 16 : 24 }]}>
          {controls.map((item, index) => (
            <ControlButton key={index} {...item} />
          ))}
        </View>
      </View>
    </View>
  )
}
const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    alignSelf: 'center',
    maxWidth: 620,
    paddingHorizontal: 24,
    gap: 12,
    paddingBottom: 8,
  },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF42',
    backgroundColor: '#FFFFFF13',
  },
  stage: { alignItems: 'center', justifyContent: 'center', flex: 1, overflow: 'hidden' },
  halo: { position: 'absolute', borderWidth: 1, backgroundColor: '#FFFFFF0E' },
  status: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginHorizontal: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF45',
    backgroundColor: '#211B46F2',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 26,
  },
  dock: {
    alignItems: 'center',
    backgroundColor: paper,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 12,
  },
  button: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  controls: { flexDirection: 'row', width: '100%', maxWidth: 470, alignItems: 'flex-start' },
  results: {
    alignItems: 'center',
    gap: 9,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: line,
  },
})
