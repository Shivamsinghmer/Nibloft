import React from 'react'
import { StyleSheet, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg'
import { useTheme } from '../ui'

// Quiet twilight landscape for the older stages. Mirror the light with the companion.
export function Horizon({
  who,
  tall = false,
  shaded = false,
}: {
  who: number
  tall?: boolean
  shaded?: boolean
}) {
  const { rtl } = useTheme()
  const glow = ['#FFAD65', '#67E5D9', '#FFAAAE'][who]
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, rtl && { transform: [{ scaleX: -1 }] }]}>
      <LinearGradient
        colors={['#161834', '#393270', '#7961BF', '#EDBCBF']}
        locations={[0, 0.43, 0.78, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Svg width="100%" height="100%" viewBox="0 0 420 350" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="dawn" cx=".5" cy=".5" rx=".5" ry=".5">
            <Stop offset="0" stopColor={glow} stopOpacity=".96" />
            <Stop offset="1" stopColor={glow} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="333" cy="288" rx="263" ry="187" fill="url(#dawn)" />
        <Path
          d="M-40 219 Q156 -5 439 104 M114 350 Q287 181 434 178"
          fill="none"
          stroke="#EBDBFF"
          strokeWidth=".75"
          opacity=".16"
        />
        {[
          [26, 96],
          [88, 74],
          [205, 42],
          [217, 138],
          [156, 116],
          [233, 104],
          [256, 71],
          [316, 107],
          [386, 151],
          [361, 208],
          [396, 244],
          [265, 224],
          [41, 187],
          [120, 255],
          [180, 226],
          [208, 273],
          [340, 52],
          [296, 23],
          [95, 39],
        ].map(([x, y], i) => (
          <Ellipse
            key={i}
            cx={x}
            cy={y}
            rx={i % 4 === 0 ? 1.5 : 0.8}
            ry={(i % 4 === 0 ? 1.5 : 0.8) * (tall ? 0.43 : 1)}
            fill="#FFF8DD"
            opacity={i % 3 === 0 ? 0.9 : 0.52}
          />
        ))}
        <Path
          d="M0 265 Q52 244 122 277 T259 280 Q307 272 362 250 T420 243 V350 H0Z"
          fill="#7866AF"
          opacity=".66"
        />
        <Path d="M0 250 Q47 256 91 279 T233 296 Q275 284 314 291 T420 263 V350 H0Z" fill="#504586" />
        <Path d="M0 281 C63 293 90 274 163 307 S331 284 420 294 V350 H0Z" fill="#30295E" />
      </Svg>
      {shaded && <LinearGradient style={StyleSheet.absoluteFill} colors={['#17123011', '#1712308C']} />}
    </View>
  )
}
