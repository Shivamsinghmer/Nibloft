import React, { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useTheme } from '../theme'
const colors = ['#FFB542', '#FFC5EE', '#70E6CF', '#8052FF', '#F76089', '#68C7FF']
// A single native timeline drives both fountains. The overlay never owns touch.
export function ProCelebration() {
  const { still } = useTheme()
  const { width, height } = useWindowDimensions()
  const t = useRef(new Animated.Value(0)).current
  const [done, finish] = React.useState(false)
  useEffect(() => {
    if (still) return
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    const burst = Animated.timing(t, {
      toValue: 1,
      duration: 2080,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    })
    burst.start(({ finished }) => {
      if (finished) finish(true)
    })
    return () => burst.stop()
  }, [still, t])
  if (still || done) return null
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {Array.from({ length: 46 }, (_, i) => {
        const side = i % 2 ? 1 : -1,
          start = (i % 7) * 0.012,
          apex = 0.29 + (i % 4) * 0.038,
          reach = width * (0.12 + ((i * 47) % 83) / 100)
        const top = height * (0.025 + ((i * 31) % 35) / 100)
        const x = t.interpolate({
          inputRange: [start, apex, 1],
          outputRange: [0, -side * reach * 0.79, -side * reach],
          extrapolate: 'clamp',
        })
        const y = t.interpolate({
          inputRange: [start, start + (apex - start) * 0.46, apex, 0.6, 0.8, 1],
          outputRange: [
            height * 0.73,
            top * 0.7 + height * 0.22,
            top,
            top + height * 0.1,
            top + height * 0.38,
            height * 1.05,
          ],
          extrapolate: 'clamp',
        })
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: side === 1 ? width - 4 : 0,
              top: 0,
              width: 5 + (i % 5),
              height: i % 3 === 0 ? 8 : 14,
              borderRadius: i % 3 === 0 ? 8 : 2,
              backgroundColor: colors[i % 6],
              opacity: t.interpolate({
                inputRange: [start, start + 0.02, 0.71, 1],
                outputRange: [0, 1, 1, 0],
              }),
              transform: [
                { translateX: x },
                { translateY: y },
                {
                  rotate: t.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', side * (430 + i * 14) + 'deg'],
                  }),
                },
                {
                  scaleX: t.interpolate({
                    inputRange: [0, 0.23, 0.52, 0.78, 1],
                    outputRange: [1, 0.36, 1, 0.3, 1],
                  }),
                },
              ],
            }}
          />
        )
      })}
    </View>
  )
}
