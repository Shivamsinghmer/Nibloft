import React, { useRef, useState } from 'react'
import { Animated, ImageBackground, PanResponder, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Polyline } from 'react-native-svg'
import { acceptPiece } from '../model'
import { accents, Action, Icon, Mascot, rooms, Round, styles as s, Tap, Txt, useTheme } from '../ui'

export function Playground({
  who,
  copy,
  exit,
}: {
  who: number
  copy: Record<string, string>
  exit: () => void
}) {
  const { still } = useTheme(),
    pad = useSafeAreaInsets(),
    [picked, setPicked] = useState<number[]>([]),
    [round, replay] = useState(0),
    [miss, error] = useState(false)
  const [box, measure] = useState({ width: 350, height: 400 })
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
  ][who].map(([x, y]) => [box.width * (round % 2 ? 1 - x : x), box.height * y])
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
    progress.current = next
    setPicked(next)
    if (next.length === 3) spring()
  }
  function spring() {
    Animated.spring(offset, {
      toValue: { x: 0, y: 0 },
      useNativeDriver: true,
      speed: 24,
      bounciness: 6,
    }).start()
  }
  const handlers = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !won && Math.abs(g.dx) + Math.abs(g.dy) > 5,
    onPanResponderGrant: () =>
      area.current?.measureInWindow((x, y) => {
        origin.current = [x, y]
      }),
    onPanResponderRelease: spring,
    onPanResponderTerminate: spring,
    onPanResponderMove: (_, g) => {
      if (progress.current.length === 3) return
      const x = g.moveX - origin.current[0],
        y = g.moveY - origin.current[1]
      if (!still)
        offset.setValue({
          x: Math.max(-box.width * 0.34, Math.min(box.width * 0.34, g.dx)),
          y: Math.max(-box.height * 0.36, Math.min(box.height * 0.36, g.dy)),
        })
      points.forEach(([a, b], i) => {
        if (Math.hypot(x - a, y - b) < 46) collect(i)
      })
    },
  })
  const msg = miss
    ? copy.next + ' ' + (picked.length + 1)
    : copy[(won ? ['raced', 'sorted', 'drawn'] : ['race', 'sort', 'draw'])[who]]
  return (
    <ImageBackground
      source={rooms[who]}
      style={{ flex: 1, paddingTop: pad.top + 12, paddingBottom: pad.bottom + 18 }}
    >
      <View style={[s.wrap, s.between]}>
        <Round label={copy.close} icon="close" glass onPress={exit} />
        <View
          style={{
            backgroundColor: '#241842C9',
            paddingHorizontal: 17,
            paddingVertical: 10,
            borderRadius: 22,
          }}
        >
          <Txt font="Bold" color="white">
            {picked.length} / 3
          </Txt>
        </View>
      </View>
      <View style={[s.wrap, { marginTop: 18 }]}>
        <View style={[s.card, s.shadow]}>
          <Txt font="Round" center size={23}>
            {msg}
          </Txt>
        </View>
      </View>
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
          maxWidth: 550,
          alignSelf: 'center',
        }}
        ref={area}
        collapsable={false}
        onLayout={(e) => measure(e.nativeEvent.layout)}
        {...handlers.panHandlers}
      >
        {who === 2 && (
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
            size={Math.min(box.width * 0.84, box.height * 0.76)}
            motion={won ? 4 : picked.length ? 1 : 2}
            beat={picked.length}
          />
        </Animated.View>
        {points.map(([x, y], i) => (
          <Tap
            key={i}
            disabled={picked.includes(i)}
            label={copy[['bolt', 'page', 'star'][who]] + ' ' + (who === 1 ? order[i] : i + 1)}
            onPress={() => collect(i)}
            style={[
              s.shadow,
              {
                position: 'absolute',
                left: x - 33,
                top: y - 33,
                width: 66,
                height: 66,
                borderRadius: 35,
                justifyContent: 'center',
                backgroundColor: picked.includes(i) ? accents[who] : '#FFFCED',
                borderColor: '#fff',
                borderWidth: 3,
              },
            ]}
          >
            <Icon
              n={picked.includes(i) ? 'check' : ['bolt', 'page', 'star'][who]}
              size={43}
              fill={who === 1 ? 'white' : '#FFDB56'}
              weight={1.6}
            />
            {who === 1 && !picked.includes(i) && (
              <Txt size={19} font="Bold" style={{ position: 'absolute', top: 14 }}>
                {order[i]}
              </Txt>
            )}
          </Tap>
        ))}
      </View>
      <View style={[s.wrap, { gap: 8 }]}>
        {won ? (
          <>
            <Action
              text={copy.replay}
              icon="refresh"
              onPress={() => {
                progress.current = []
                setPicked([])
                replay(round + 1)
              }}
            />
            <Action text={copy.finish} soft icon="check" onPress={exit} />
          </>
        ) : (
          <Action text={copy.close} soft icon="close" onPress={exit} />
        )}
      </View>
    </ImageBackground>
  )
}
