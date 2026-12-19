import { useEffect, useRef, useState } from 'react'
import { Animated, ActivityIndicator, View } from 'react-native'
import type { ActivityStep } from '../services/chatTools'
import { Icon, Tap, Txt, purple, sub, useTheme } from '../ui'
import { AppMark } from './AppMarks'

function Elapsed({ from, to, light = false }: { from: number; to?: number; light?: boolean }) {
  const [tick, set] = useState(Date.now)
  useEffect(() => {
    if (to != null) return
    set(Date.now())
    const timer = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [to])
  const seconds = Math.max(0, Math.floor(((to ?? tick) - from) / 1000))
  return (
    <Txt color={light ? sub : '#C7C3DC'} size={12} style={{ fontVariant: ['tabular-nums'] }}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </Txt>
  )
}

function Step({
  event,
  first,
  last,
  attempt,
}: {
  event: ActivityStep
  first: boolean
  last: boolean
  attempt: number
}) {
  const { t, still } = useTheme()
  const fade = useRef(new Animated.Value(still ? 1 : 0)).current
  useEffect(() => {
    if (still) {
      fade.setValue(1)
      return
    }
    const motion = Animated.timing(fade, { toValue: 1, duration: 190, useNativeDriver: true })
    motion.start()
    return () => motion.stop()
  }, [still, fade])
  const { source, label, state, count } = event
  const active = state === 'working'
  const issue = state === 'issue'
  const color = issue ? '#FFACB3' : state === 'review' ? '#FFD789' : active ? '#C2B6FF' : '#7DDADB'
  return (
    <Animated.View
      style={{
        opacity: fade,
        transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        minHeight: 43,
      }}
    >
      <View style={{ alignSelf: 'stretch', width: 12, alignItems: 'center', justifyContent: 'center' }}>
        {!first && (
          <View
            style={{ position: 'absolute', top: 0, bottom: '50%', width: 1.5, backgroundColor: '#706E97' }}
          />
        )}
        {!last && (
          <View
            style={{ position: 'absolute', top: '50%', bottom: 0, width: 1.5, backgroundColor: '#706E97' }}
          />
        )}
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: color,
            borderWidth: 2,
            borderColor: '#242238',
          }}
        />
      </View>
      {source ? (
        <AppMark name={source} size={15} />
      ) : (
        <View style={{ width: 25, alignItems: 'center' }}>
          <Icon n="spark" size={17} color="#CDC2FF" />
        </View>
      )}
      <View style={{ flex: 1, paddingVertical: 7, gap: 2 }}>
        <Txt size={14} color={issue ? color : '#FAF9FF'} font="Bold">
          {t(label)}
          {count != null ? ' · ' + count : ''}
        </Txt>
        {attempt > 1 && (
          <Txt size={12} color="#CCC7E2">
            {t('Try again')} · {attempt}
          </Txt>
        )}
      </View>
      {active ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Icon n={issue ? 'refresh' : state === 'review' ? 'pause' : 'check'} color={color} size={15} />
      )}
      {(active || event.ended != null) && <Elapsed from={event.at} to={event.ended} />}
    </Animated.View>
  )
}

export function WorkActivity({ events, compact = false }: { events: ActivityStep[]; compact?: boolean }) {
  const { t } = useTheme()
  const [expanded, expand] = useState(!compact)
  const latest = events.at(-1)
  if (!latest) return null
  const running = latest.state === 'working'
  const activity = t('Activity')
  const title = activity === 'Activity' ? 'Checkpoints' : activity
  const done = events.filter((e) => e.state === 'done').length
  return (
    <View
      style={{
        backgroundColor: '#242238',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 3,
        width: '100%',
      }}
    >
      <Tap
        id="work-activity"
        expanded={expanded}
        onPress={() => expand(!expanded)}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        {!expanded && running ? (
          <ActivityIndicator size="small" color="#D1C4FF" />
        ) : (
          <Icon n="list" size={18} color="#C6B9FF" />
        )}
        <Txt
          accessibilityLiveRegion="polite"
          font="Bold"
          color="white"
          size={14}
          style={{ flex: 1, marginHorizontal: 8, paddingVertical: 8 }}
        >
          {expanded ? title : t(latest.label)}
          {!expanded && latest.count != null ? ' · ' + latest.count : ''}
        </Txt>
        {events.length > 1 && (
          <Txt color="#D6D1EF" size={12} style={{ marginEnd: 9 }}>
            {done}/{events.length}
          </Txt>
        )}
        <Elapsed from={events[0].at} to={running ? undefined : (latest.ended ?? latest.at)} />
        <View style={{ marginStart: 8 }}>
          <Icon n={expanded ? 'down' : 'next'} color="#DBD6F5" size={15} />
        </View>
      </Tap>
      {expanded && (
        <View style={{ borderTopWidth: 1, borderColor: '#403E58', paddingVertical: 4 }}>
          {events.map((event, i) => {
            const attempts = events
              .slice(0, i)
              .filter(
                (e) => e.source === event.source && e.label === event.label && e.state === 'issue',
              ).length
            return (
              <Step
                key={i + '-' + event.at}
                event={event}
                first={i === 0}
                last={i === events.length - 1}
                attempt={1 + attempts}
              />
            )
          })}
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
      <Elapsed from={start} light />
    </View>
  )
}
