import React from 'react'
import Svg, { Path, G, Ellipse, Circle } from 'react-native-svg'
export function Dash({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 144 144">
      <G stroke="#15254C" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        {[1, -1].map((d) => (
          <G key={d} transform={d === 1 ? '' : 'translate(144 0) scale(-1 1)'}>
            <Path fill="#FF932F" d="M32 50Q18 20 31 6Q35 27 55 30L52 53Z" />
            <Path d="M29 31L40 25" stroke="#FFE794" />
            <Path fill="#47D7FF" d="M41 63L12 39Q5 66 27 68L6 60L12 89L4 99L18 98L23 112L47 90Z" />
            <Ellipse fill="#FF902A" cx={53} cy={118} rx={17} ry={10} />
          </G>
        ))}
        <Path
          fill="#377AEB"
          d="M22 72Q15 26 72 24Q129 23 122 72Q120 92 104 101Q99 119 72 119Q44 119 40 101Q19 92 22 72Z"
        />
        <Ellipse fill="#C6ECFF" cx={72} cy={72} rx={40} ry={26} stroke="none" />
        <Path fill="#FF822A" d="M34 92Q73 105 110 92L107 103Q72 115 37 103Z" />
        <Path d="M72 91L62 105H70L68 115L82 99H75L78 91Z" fill="#FFD550" strokeWidth={1.7} />
        {[1, -1].map((d) => (
          <G key={d} transform={d === 1 ? '' : 'translate(144 0) scale(-1 1)'}>
            <Ellipse cx={54} cy={68} rx={11} ry={13} fill="#222454" />
            <Circle cx={51} cy={64} r={4.3} fill="white" stroke="none" />
            <Path d="M41 52L57 54" />
            <Ellipse cx={52} cy={33} rx={19} ry={14} fill="#FFBD32" />
            <Ellipse cx={52} cy={33} rx={14} ry={10} fill="#1ECDE8" />
            <Path d="M44 32L49 27" stroke="white" />
            <Circle cx={21} cy={88} r={10} fill="#4687FD" />
          </G>
        ))}
        <Path d="M63 82Q72 85 81 82Q72 95 63 82Z" fill="#FF716D" />
      </G>
    </Svg>
  )
}
