import { scrolling } from '../components/Motion'
import React, { useRef, useState } from 'react'
import { Animated, Image, PanResponder, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Polyline } from 'react-native-svg'
import { acceptPiece, games } from '../model'
import { Horizon } from '../components/Horizon'
import { Progress } from '../components/StageControls'
import { accents, Action, Enter, Icon, Mascot, rooms, Round, styles as s, Tap, Txt, useTheme } from '../ui'

export function Playground({
  who,
  copy,
  exit,
  embedded = false,
}: {
  who: number
  copy: Record<string, string>
  exit: () => void
  embedded?: boolean
}) {
  const { still, mature } = useTheme(),
    pad = useSafeAreaInsets(),
    [picked, setPicked] = useState<number[]>([]),
    [round, replay] = useState(0),
    [miss, error] = useState(false)
  const [box, measure] = useState({ width: 350, height: 400 })
  const start = useRef(0)
  const [elapsed, setElapsed] = useState(0)
  const diameter = Math.min(66, Math.max(44, box.height * 0.25), box.width * 0.2)
  const order = round % 2 ? [2, 3, 1] : [3, 1, 2]
  const points = [
    [
      [0.16, 0.22],
      [0.83, 0.16],
      [0.78, 0.83],
    ],
    [
      [0.2, 0.13],
      [0.15, 0.83],
      [0.84, 0.8],
    ],
    [
      [0.14, 0.76],
      [0.2, 0.11],
      [0.85, 0.63],
    ],
  ][who].map(([x, y]) => {
    const inset = diameter / 2 + 3
    const clamp = (pos: number, length: number) => Math.max(inset, Math.min(length - inset, pos * length))
    return [clamp(round % 2 ? 1 - x : x, box.width), clamp(y, box.height)]
  })
  const won = picked.length === 3
  const offset = useRef(new Animated.ValueXY()).current
  const area = useRef<View>(null),
    origin = useRef([0, 0]),
    progress = useRef<number[]>([])
  function collect(i: number) {
    const prev = progress.current
    if (prev.includes(i)) return
    const next = acceptPiece(who, prev, order, i)
    error(next === prev)
    if (next === prev) return
    if (!prev.length) start.current = Date.now()
    if (next.length === 3) setElapsed(Math.max(0, Date.now() - start.current))
    progress.current = next
    setPicked(next)
    if (next.length === 3) spring()
  }
  function spring() {
    if (still) {
      offset.setValue({ x: 0, y: 0 })
      return
    }
    Animated.spring(offset, {
      toValue: { x: 0, y: 0 },
      useNativeDriver: true,
      speed: 24,
      bounciness: 6,
    }).start()
  }
  const handlers = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !won && Math.abs(g.dx) + Math.abs(g.dy) > 5,
    onPanResponderGrant: () => {
      offset.stopAnimation()
      origin.current = []
      area.current?.measureInWindow((x, y) => {
        origin.current = [x, y]
      })
    },
    onPanResponderRelease: spring,
    onPanResponderTerminate: spring,
    onPanResponderMove: (_, g) => {
      if (progress.current.length === 3 || !origin.current.length) return
      const x = g.moveX - origin.current[0],
        y = g.moveY - origin.current[1]
      if (!still)
        offset.setValue({
          x: Math.max(-box.width * 0.34, Math.min(box.width * 0.34, g.dx)),
          y: Math.max(-box.height * 0.36, Math.min(box.height * 0.36, g.dy)),
        })
      points.forEach(([a, b], i) => {
        if (Math.hypot(x - a, y - b) < diameter * 0.68) collect(i)
      })
    },
  })
  const msg = miss
    ? copy.next + ' ' + (picked.length + 1)
    : copy[(won ? ['raced', 'sorted', 'drawn'] : ['race', 'sort', 'draw'])[who]]
  return (
    <View
      style={{
        flex: 1,
        paddingTop: embedded ? 6 : pad.top + 12,
        paddingBottom: embedded ? 8 : pad.bottom + 15,
        overflow: 'hidden',
      }}
    >
      {mature ? (
        <Horizon who={who} tall />
      ) : (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={rooms[who]} style={{ width: '100%', height: '100%' }} />
        </View>
      )}
      <View style={[s.wrap, s.between, { paddingHorizontal: embedded ? 10 : 20 }]}>
        <Round label={copy.close} icon="close" glass onPress={exit} />
        <View
          style={{
            flex: 1,
            gap: 6,
            paddingHorizontal: 14,
            paddingVertical: 9,
            backgroundColor: '#241842C9',
            borderRadius: 18,
          }}
        >
          <View style={s.between}>
            <Txt font="Bold" color="white" size={15} style={{ flex: 1 }}>
              {copy[games[who]]}
            </Txt>
            <Txt font="Bold" color={accents[who]} size={15}>
              {picked.length} / 3
            </Txt>
          </View>
          <Progress light count={picked.length} total={3} />
        </View>
      </View>
      <View
        style={[
          s.wrap,
          {
            marginTop: embedded ? 6 : 17,
            paddingHorizontal: embedded ? 10 : 20,
            maxHeight: embedded ? '26%' : '28%',
          },
        ]}
      >
        <ScrollView
          {...scrolling}
          nestedScrollEnabled
          style={{ backgroundColor: mature ? '#231D46CD' : '#FFFDF5', borderRadius: 20 }}
          contentContainerStyle={{ padding: embedded ? 9 : 15 }}
        >
          <Enter key={msg}>
            <Txt
              accessibilityLiveRegion="polite"
              color={mature ? 'white' : undefined}
              font="Round"
              center
              size={embedded ? 16 : mature ? 19 : 22}
            >
              {msg}
            </Txt>
            {mature && won && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  marginTop: 6,
                }}
              >
                <Icon n="clock" color={accents[who]} size={16} />
                <Txt font="Bold" size={14} color={accents[who]}>
                  {(elapsed / 1000).toFixed(2)} s
                </Txt>
              </View>
            )}
          </Enter>
        </ScrollView>
      </View>
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
          maxWidth: 550,
          alignSelf: 'center',
          direction: 'ltr',
        }}
        ref={area}
        collapsable={false}
        onLayout={(e) => {
          measure(e.nativeEvent.layout)
          area.current?.measureInWindow((x, y) => {
            origin.current = [x, y]
          })
        }}
        {...handlers.panHandlers}
      >
        {who === 2 && picked.length > 1 && (
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            <Polyline
              points={(won ? [...picked, picked[0]] : picked).map((i) => points[i].join(',')).join(' ')}
              stroke="#FFF7AE"
              strokeWidth={4}
              strokeDasharray="6,8"
              fill="none"
            />
          </Svg>
        )}
        <Animated.View style={{ transform: offset.getTranslateTransform() }}>
          <Mascot
            who={who}
            size={Math.max(1, Math.min(box.width * (mature ? 0.66 : 0.8), box.height * 0.72))}
            motion={won ? 4 : picked.length ? 1 : 2}
            beat={picked.length}
          />
        </Animated.View>
        {points.map(([x, y], i) => (
          <Tap
            key={round + '-' + i}
            disabled={picked.includes(i)}
            label={copy[['bolt', 'page', 'star'][who]] + ' ' + (who === 1 ? order[i] : i + 1)}
            onPress={() => collect(i)}
            style={[
              s.shadow,
              {
                position: 'absolute',
                left: x - diameter / 2,
                top: y - diameter / 2,
                width: diameter,
                height: diameter,
                borderRadius: 35,
                justifyContent: 'center',
                backgroundColor: picked.includes(i) ? accents[who] : '#FFFCED',
                borderColor: '#fff',
                borderWidth: 3,
              },
            ]}
          >
            <Enter
              key={String(picked.includes(i))}
              style={{ alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon
                n={picked.includes(i) ? 'check' : ['bolt', 'page', 'star'][who]}
                size={diameter * 0.64}
                fill={who === 1 ? 'white' : '#FFDB56'}
                weight={1.6}
              />
              {who === 1 && !picked.includes(i) && (
                <Txt size={diameter * 0.29} font="Bold" style={{ position: 'absolute', paddingTop: 4 }}>
                  {order[i]}
                </Txt>
              )}
            </Enter>
          </Tap>
        ))}
      </View>
      {won && (
        <Enter style={[s.wrap, { gap: 8, flexDirection: 'row', paddingHorizontal: embedded ? 10 : 20 }]}>
          <View style={{ flex: 1 }}>
            <Action
              text={copy.replay}
              icon="refresh"
              onPress={() => {
                progress.current = []
                setPicked([])
                error(false)
                replay(round + 1)
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Action text={copy.finish} soft icon="check" onPress={exit} />
          </View>
        </Enter>
      )}
    </View>
  )
}
