import React, { useEffect, useMemo, useRef } from 'react'
import { Animated, Easing, View } from 'react-native'
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg'
import { Tap, useTheme } from '../ui'

// Small illustrations in the same light as their rooms. They move as one
// texture. The invisible parts of the flight path never intercept a drag.
const Illustration = React.memo(function Illustration({ room }: { room: number }) {
  const glow = ['#FFDB9A', '#E4FF76', '#F8D0FF'][room]
  return (
    <Svg width={76} height={76} viewBox="0 0 96 96">
      <Defs>
        <RadialGradient id="halo" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={glow} stopOpacity=".97" />
          <Stop offset="1" stopColor={glow} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="tail" x1="0" x2="1" y1="0" y2="0">
          <Stop offset="0" stopColor="#FFE269" />
          <Stop offset="1" stopColor="#F596FF" stopOpacity=".05" />
        </LinearGradient>
      </Defs>
      <Circle cx={48} cy={48} r={48} fill="url(#halo)" />
      {room === 0 ? (
        <G stroke="#743F44" strokeWidth="1.9" strokeLinejoin="round">
          <Path d="M14 30L83 40 57 54 48 74 38 53Z" fill="#FFF9DB" />
          <Path d="M14 30L57 54 48 74 38 53Z" fill="#F9A35A" />
          <Path d="M14 30L41 48 48 74 27 59Z" fill="#FFF0BD" />
          <Path d="M14 30L41 48 57 54" stroke="#FFF" strokeWidth="2.6" fill="none" />
          <Path d="M70 55Q90 61 77 69Q70 73 73 65" fill="none" stroke="#FFF" strokeDasharray="3 4" />
        </G>
      ) : room === 1 ? (
        <G>
          <G fill="#E5FFF3" stroke="#2B6C68" strokeWidth="1.7">
            <Ellipse cx="32" cy="33" rx="10" ry="19" transform="rotate(-42 32 33)" />
            <Ellipse cx="60" cy="30" rx="11" ry="20" transform="rotate(28 60 30)" />
          </G>
          <Ellipse cx="53" cy="57" rx="15" ry="18" fill="#FFF782" stroke="#425935" strokeWidth={2} />
          <Ellipse cx="43" cy="45" rx="15" ry="13" fill="#27404A" />
          <Path
            d="M37 36Q29 21 23 27M46 34Q46 20 52 20"
            stroke="#27404A"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
          <Circle cx="37" cy="44" r="3" fill="#FAFFF0" />
          <Circle cx="47" cy="43" r="3" fill="#FAFFF0" />
          <Ellipse cx="57" cy="62" rx="6" ry="4" fill="#FFFDE0" />
        </G>
      ) : (
        <G>
          <Path d="M34 43Q49 21 90 17Q66 29 51 58Z" fill="url(#tail)" />
          <Path
            d="M50 52Q68 33 87 31M58 34L72 25"
            fill="none"
            stroke="#FFF2BB"
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <Path
            d="M33 26Q35 23 38 27L47 39 63 39Q68 39 65 44L54 56 58 72Q59 77 54 75L38 68 24 76Q19 78 20 73L22 57 9 47Q6 43 11 42L26 39Z"
            fill="#FFDA62"
            stroke="#884680"
            strokeLinejoin="round"
            strokeWidth={2}
          />
          <Path d="M15 45L29 42 35 31 38 38 28 46Z" fill="#FFF8CA" />
          <Path
            d="M27 53Q29 48 32 52M40 51Q43 47 45 51"
            fill="none"
            stroke="#5B3863"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </G>
      )}
      <Path
        d="M17 8Q17 17 24 18Q17 19 17 27Q16 19 9 18Q16 17 17 8M76 65Q77 73 84 74Q77 75 76 83Q75 75 69 74Q75 73 76 65"
        fill="#FFF8D8"
      />
    </Svg>
  )
})

export function RoomVisitor({
  room,
  span,
  height,
  react,
  beat,
}: {
  room: number
  span: number
  height: number
  react: () => void
  beat: number
}) {
  const { t, still, rtl } = useTheme()
  const travel = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (still || !beat) {
      travel.setValue(0)
      return
    }
    travel.setValue(0)
    const animation = Animated.timing(travel, {
      toValue: 1,
      duration: [1630, 1850, 1360][room],
      easing: Easing.inOut(Easing.quad),
      isInteraction: false,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [beat, still, room, travel])
  const transform = useMemo(() => {
    const inputRange = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]
    const arc = [
      [0, 0.03, 0.18, 0.52, 0.48, 0.1, 0],
      [0, 0.11, 0.41, 0.32, 0.58, 0.03, 0],
      [0, 0.12, 0.49, 0.59, 0.22, 0.05, 0],
    ][room]
    return [
      {
        translateX: travel.interpolate({
          inputRange,
          outputRange: [0, 0.16, 0.62, 1, 0.72, 0.23, 0].map((x) => x * span * (rtl ? 1 : -1)),
        }),
      },
      { translateY: travel.interpolate({ inputRange, outputRange: arc.map((y) => y * height) }) },
      {
        rotate: travel.interpolate({
          inputRange,
          outputRange: ['0deg', '-14deg', '-24deg', '-6deg', '22deg', '12deg', '0deg'],
        }),
      },
      { scale: travel.interpolate({ inputRange, outputRange: [1, 1.09, 0.86, 1, 0.88, 1.06, 1] }) },
    ]
  }, [room, span, rtl, height, travel])
  return (
    <Animated.View style={{ transform }}>
      <Tap id="room-visitor" label={t('Tap to say hello')} onPress={react}>
        <View pointerEvents="none" style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}>
          <Illustration room={room} />
        </View>
      </Tap>
    </Animated.View>
  )
}
