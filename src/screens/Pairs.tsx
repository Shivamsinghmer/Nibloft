import { scrolling } from '../components/Motion'
import React, { useEffect, useState } from 'react'
import { View, ScrollView, Animated, Easing } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useActivity, useLocalDay } from '../hooks/useActivity'
import { useSession } from '../hooks/useSession'
import { emptyRound, faces, flip, pairBoard } from '../services/activities'
import copy from '../data/activity-copy.json'
import { Action, Icon, Mascot, Round, Tap, Txt, inks, tints, styles as s, useTheme, purple } from '../ui'
import { Horizon } from '../components/Horizon'
import { ActivityStatus } from '../components/ActivityStatus'
import { Progress } from '../components/StageControls'

function usePuzzle() {
  const { lang, level } = useSession()
  const count = level === 0 ? 3 : level < 3 ? 6 : 8
  const today = useLocalDay()
  const scores = useActivity('nibloft.pairs.1.' + level, { day: 0, moves: 0 })
  return {
    today,
    count,
    scores,
    best: scores.data.day === today ? scores.data.moves : 0,
    labels: copy[lang - 1],
  }
}
export function DailyGame() {
  const { count, labels, best } = usePuzzle()
  const { t, go, who } = useSession()
  const { mature } = useTheme()
  return (
    <Tap
      label={labels[1]}
      onPress={() => go('pairs')}
      style={{ borderRadius: mature ? 22 : 28, overflow: 'hidden', backgroundColor: '#202046' }}
    >
      <Horizon who={who} shaded />
      <View style={{ flex: 1, padding: 18, gap: 7 }}>
        <Txt font="Bold" size={14} color="#FFDF93">
          {t('Today')} · {count} × 2
        </Txt>
        <Txt font="Round" size={24} color="white">
          {labels[1]}
        </Txt>
        {best > 0 && (
          <Txt size={14} color="white">
            {labels[3]} · {best}
          </Txt>
        )}
        <View
          style={{
            alignSelf: 'flex-start',
            borderRadius: 16,
            paddingHorizontal: 14,
            paddingVertical: 9,
            backgroundColor: 'white',
            flexDirection: 'row',
            gap: 6,
            alignItems: 'center',
          }}
        >
          <Icon n="play" fill={purple} color={purple} size={15} />
          <Txt font="Bold" color={purple} size={14} style={{ flexShrink: 1 }}>
            {t(best ? 'Play again' : 'Play')}
          </Txt>
        </View>
      </View>
      <View
        style={{
          width: 104,
          marginEnd: 15,
          flexDirection: 'row',
          gap: 6,
          flexWrap: 'wrap',
          transform: [{ rotate: '7deg' }],
        }}
      >
        {['bolt', 'heart', 'heart', 'bolt'].map((f, i) => (
          <View
            key={i}
            style={[s.tile, { width: 48, height: 51, backgroundColor: tints[i === 1 || i === 2 ? 0 : 2] }]}
          >
            <Icon n={f} color={inks[i === 1 || i === 2 ? 0 : 2]} size={30} weight={2.2} />
          </View>
        ))}
      </View>
    </Tap>
  )
}
function Tile({
  open,
  matched,
  face,
  index,
  choose,
}: {
  open: boolean
  matched: boolean
  face: string
  index: number
  choose: () => void
}) {
  const { still, mature } = useTheme()
  const [turn] = useState(() => new Animated.Value(open ? 1 : 0))
  useEffect(() => {
    if (still) {
      turn.setValue(open ? 1 : 0)
      return
    }
    const anim = Animated.timing(turn, {
      toValue: open ? 1 : 0,
      duration: 175,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [open, still, turn])
  const tone = faces.indexOf(face) % 3
  return (
    <Tap
      selected={open}
      label={String(index + 1) + (open ? ' · ' + String(faces.indexOf(face) + 1) : '')}
      onPress={choose}
      style={{ flex: 1 }}
    >
      <Animated.View
        style={{
          width: '100%',
          aspectRatio: 1,
          borderRadius: mature ? 15 : 21,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: matched ? '#B9F3DB' : open ? tints[tone] : '#534599',
          borderWidth: 1.5,
          borderColor: open ? 'white' : '#A69CDF',
          transform: [{ scaleX: turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.42, 1] }) }],
        }}
      >
        {open ? (
          <Icon n={face} size={32} color={matched ? '#126149' : inks[tone]} weight={2.2} />
        ) : (
          <Txt font="Round" size={24} color="#E3DDFF">
            {index + 1}
          </Txt>
        )}
        {matched && (
          <View style={{ position: 'absolute', top: 4, end: 4 }}>
            <Icon n="check" color="#126149" size={13} weight={2.7} />
          </View>
        )}
      </Animated.View>
    </Tap>
  )
}
export function Pairs({ embedded = false }: { embedded?: boolean }) {
  const { go, t, who } = useSession()
  const { today, count, labels, scores, best } = usePuzzle()
  const [session, start] = useState({ day: today, round: 0 })
  const board = pairBoard(session.day, count, session.round)
  const [round, change] = useState(emptyRound)
  const pad = useSafeAreaInsets()
  const won = round.matched.length === board.length
  const cols = count === 3 ? 3 : 4
  useEffect(() => {
    if (round.second === undefined) return
    const timer = setTimeout(() => change(({ matched, moves }) => ({ matched, moves })), 800)
    return () => clearTimeout(timer)
  }, [round.second])
  function choose(index: number) {
    if (!scores.ready || won) return
    const next = flip(board, round, index)
    change(next)
    if (next.matched.length === board.length && session.day === today && (!best || next.moves < best))
      scores.save({ day: today, moves: next.moves })
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#201C43' }}>
      <Horizon who={who} tall shaded />
      <ScrollView
        {...scrolling}
        contentContainerStyle={[
          s.wrap,
          {
            paddingHorizontal: embedded ? 12 : 20,
            paddingTop: embedded ? 10 : pad.top + 12,
            paddingBottom: embedded ? 12 : pad.bottom + 20,
            gap: 16,
            flexGrow: 1,
            maxWidth: 475,
          },
        ]}
      >
        <View style={s.between}>
          <Round glass label={t('Back')} icon="back" onPress={() => go('play')} />
          <Txt color="white" size={21} style={{ flex: 1 }} font="Round">
            {labels[1]}
          </Txt>
          <Txt color="#AFFADC" font="Bold">
            {round.matched.length / 2} / {count}
          </Txt>
        </View>
        <ActivityStatus state={scores} />
        <Progress light count={round.matched.length / 2} total={count} />
        <View style={[s.between, { flexWrap: 'wrap' }]}>
          <Txt color="white" font="Bold" style={{ fontVariant: ['tabular-nums'] }}>
            {labels[2]} · {round.moves}
          </Txt>
          <Txt color="#FFE6A6" font="Bold">
            {labels[3]} · {best || '—'}
          </Txt>
        </View>
        {Array.from({ length: board.length / cols }, (_, row) => (
          <View key={row} style={{ flexDirection: 'row', gap: 9 }}>
            {board.slice(row * cols, row * cols + cols).map((face, j) => {
              const index = row * cols + j,
                matched = round.matched.includes(index)
              return (
                <Tile
                  key={session.round + '-' + index}
                  index={index}
                  face={face}
                  open={matched || round.first === index || round.second === index}
                  matched={matched}
                  choose={() => choose(index)}
                />
              )
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Mascot
            who={who}
            size={72}
            motion={won ? 4 : round.matched.length ? 1 : 0}
            beat={round.matched.length}
          />
          <Txt style={{ flexShrink: 1 }} accessibilityLiveRegion="polite" color="white" font="Bold">
            {!won && !round.matched.length && round.second === undefined
              ? labels[1]
              : t(won ? 'Nice work!' : round.second !== undefined ? 'Try again' : 'Keep going')}
          </Txt>
        </View>
        {won && (
          <Action
            text={t('Play again')}
            icon="refresh"
            onPress={() => {
              change(emptyRound)
              start({ day: today, round: today === session.day ? session.round + 1 : 0 })
            }}
          />
        )}
      </ScrollView>
    </View>
  )
}
