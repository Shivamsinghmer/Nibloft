import { useEffect, useRef, useState } from 'react'
import { Animated, ActivityIndicator, View } from 'react-native'
import type { ActivityStep } from '../services/chatTools'
import { Icon, Tap, Txt, purple, sub, useTheme } from '../ui'
import { AppMark, AppMarks } from './AppMarks'

function Elapsed({ from, to }: { from: number; to?: number }) {
  const [tick, set] = useState(Date.now)
  useEffect(() => {
    if (to != null) return
    set(Date.now())
    const timer = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [to])
  const seconds = Math.max(0, Math.floor(((to ?? tick) - from) / 1000))
  return (
    <Txt color={sub} size={13} style={{ fontVariant: ['tabular-nums'] }}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </Txt>
  )
}

function Step({ event }: { event: ActivityStep }) {
  const { t, still } = useTheme()
  const fade = useRef(new Animated.Value(still ? 1 : 0)).current
  useEffect(() => {
    if (still) {
      fade.setValue(1)
      return
    }
    const motion = Animated.timing(fade, { toValue: 1, duration: 210, useNativeDriver: true })
    motion.start()
    return () => motion.stop()
  }, [still, fade])
  const { source, label, state, count } = event
  const color = state === 'issue' ? '#9F3155' : state === 'done' ? '#076A54' : purple
  return (
    <Animated.View
      style={{
        opacity: fade,
        transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        minHeight: 35,
      }}
    >
      <View style={{ width: 26, alignItems: 'center' }}>
        {source ? <AppMark name={source} size={16} /> : <Icon n="spark" size={16} color={purple} />}
      </View>
      <Txt size={14} style={{ flex: 1 }} color={color} font={state === 'done' ? 'Body' : 'Bold'}>
        {t(label)}
        {count != null ? ' · ' + count : ''}
      </Txt>
      {state === 'working' ? (
        <ActivityIndicator size="small" color={purple} />
      ) : (
        <Icon
          n={state === 'done' ? 'check' : state === 'issue' ? 'refresh' : 'clock'}
          size={16}
          color={color}
        />
      )}
    </Animated.View>
  )
}

export function WorkActivity({ events, compact = false }: { events: ActivityStep[]; compact?: boolean }) {
  const { t } = useTheme()
  const [expanded, expand] = useState(!compact)
  const latest = events.at(-1)
  if (!latest) return null
  const running = latest.state === 'working'
  const sources = [...new Set(events.flatMap((e) => (e.source ? [e.source] : [])))]
  return (
    <View
      style={{
        backgroundColor: '#F5F2FF',
        borderRadius: 19,
        borderColor: '#E7DEFF',
        borderWidth: 1,
        paddingHorizontal: 13,
        paddingVertical: 7,
        gap: 4,
        width: '100%',
      }}
    >
      <Tap
        id="work-activity"
        onPress={() => expand(!expanded)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}
      >
        {running ? (
          <ActivityIndicator size="small" color={purple} />
        ) : (
          <Icon n="spark" size={18} color={purple} />
        )}
        <Txt accessibilityLiveRegion="polite" font="Bold" color={purple} size={15} style={{ flex: 1 }}>
          {t(expanded ? 'Activity' : latest.label)}
          {!expanded && latest.count != null ? ' · ' + latest.count : ''}
        </Txt>
        <AppMarks names={sources} size={14} overlap={9} />
        <Elapsed from={events[0].at} to={running ? undefined : (latest.ended ?? latest.at)} />
        <Icon n={expanded ? 'down' : 'next'} color={sub} size={16} />
      </Tap>
      {expanded && (
        <View style={{ borderTopWidth: 1, borderColor: '#E2DBF4', paddingVertical: 3 }}>
          {events.map((event, i) => (
            <Step event={event} key={i + '-' + event.at} />
          ))}
        </View>
      )}
    </View>
  )
}

export function Thinking({ label }: { label: string }) {
  const [start] = useState(Date.now)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
      <ActivityIndicator color={purple} />
      <Txt accessibilityLiveRegion="polite" size={14} style={{ flex: 1 }} color={purple} font="Bold">
        {label}
      </Txt>
      <Elapsed from={start} />
    </View>
  )
}
