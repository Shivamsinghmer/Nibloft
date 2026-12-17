import React, { useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import { Icon, Tap, Txt, ink, purple, useTheme } from '../ui'

// Equal slots allow translated labels to wrap without shifting the moving selection.
export function Options({
  labels,
  index,
  choose,
  light = false,
  disabled = false,
}: {
  labels: string[]
  index: number
  choose: (i: number) => void
  light?: boolean
  disabled?: boolean
}) {
  const { still, rtl, mature } = useTheme()
  const [width, measure] = useState(0)
  const position = useRef(new Animated.Value(Math.max(0, index))).current
  const step = width / labels.length
  useEffect(() => {
    if (index < 0) return
    if (still) {
      position.setValue(index)
      return
    }
    const slide = Animated.timing(position, {
      toValue: index,
      duration: 145,
      easing: Easing.bezier(0.2, 0.8, 0.3, 1),
      useNativeDriver: true,
    })
    slide.start()
    return () => slide.stop()
  }, [index, still, position])
  const radius = mature ? 13 : 21
  return (
    <View style={{ padding: 4, backgroundColor: light ? '#FFFFFF26' : '#EEEAF9', borderRadius: radius + 4 }}>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => measure(e.nativeEvent.layout.width)}>
        {!!step && index >= 0 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              start: 0,
              width: step,
              borderRadius: radius,
              backgroundColor: light ? '#FFFFFF3B' : 'white',
              borderWidth: 1,
              borderColor: light ? 'white' : '#D0C2FF',
              transform: [{ translateX: Animated.multiply(position, rtl ? -step : step) }],
            }}
          />
        )}
        {labels.map((text, i) => (
          <Tap
            key={i}
            selected={index === i}
            disabled={disabled}
            onPress={() => choose(i)}
            style={{ flex: 1, minHeight: 44, justifyContent: 'center', padding: 3 }}
          >
            <Txt
              style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}
              center
              size={mature ? 14 : 15}
              font="Bold"
              color={light ? 'white' : index === i ? purple : ink}
            >
              {text}
            </Txt>
          </Tap>
        ))}
      </View>
    </View>
  )
}

export function Check({ done }: { done: boolean }) {
  const { still, mature } = useTheme()
  const value = useRef(new Animated.Value(done ? 1 : 0)).current
  useEffect(() => {
    if (still) {
      value.setValue(done ? 1 : 0)
      return
    }
    const anim = Animated.spring(value, {
      toValue: done ? 1 : 0,
      speed: 34,
      bounciness: done ? 7 : 0,
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [done, still, value])
  const size = mature ? 24 : 30
  const shape = { width: size, height: size, borderRadius: mature ? 9 : 16 }
  return (
    <View style={shape}>
      <View style={[StyleSheet.absoluteFill, shape, { borderWidth: 2, borderColor: '#C7BFDD' }]} />
      <Animated.View
        style={[
          shape,
          {
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#08765E',
            opacity: value,
            transform: [{ scale: value }],
          },
        ]}
      >
        <Icon n="check" color="white" weight={2.5} size={size - 5} />
      </Animated.View>
    </View>
  )
}

export function Progress({ count, total, light = false }: { count: number; total: number; light?: boolean }) {
  const { still, rtl } = useTheme()
  const fraction = total ? Math.min(count / total, 1) : 0
  const fill = useRef(new Animated.Value(fraction)).current
  const [width, measure] = useState(0)
  useEffect(() => {
    if (still) {
      fill.setValue(fraction)
      return
    }
    const anim = Animated.timing(fill, {
      toValue: fraction,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [fill, still, fraction])
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: count }}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={{
        backgroundColor: light ? '#FFFFFF40' : '#E7E1F6',
        overflow: 'hidden',
        height: 6,
        borderRadius: 5,
      }}
    >
      {!!width && (
        <Animated.View
          style={{
            flex: 1,
            backgroundColor: light ? '#71ECCC' : purple,
            borderRadius: 5,
            transform: [
              {
                translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [rtl ? width : -width, 0] }),
              },
            ],
          }}
        />
      )}
    </View>
  )
}
