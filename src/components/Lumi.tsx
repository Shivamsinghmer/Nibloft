import React from 'react'
import Svg, { Path, Ellipse, G, Circle } from 'react-native-svg'
export function Lumi({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 144 144">
      <G stroke="#41204A" strokeWidth={2.7} strokeLinejoin="round" strokeLinecap="round">
        {[1, -1].map((n) => (
          <G key={n} transform={n === 1 ? '' : 'translate(144 0) scale(-1 1)'}>
            <Path fill="#FF6188" d="M48 56C-2 13 41 0 50 40C29 2 1 42 26 56C-3 47 -1 84 30 73Z" />
            <Path d="M35 48L29 37M23 54L14 48" stroke="#FFBCB1" strokeWidth={4} />
            <Ellipse fill="#F7779E" cx={53} cy={119} rx={15} ry={8} />
          </G>
        ))}
        <Path
          fill="#FF9EB9"
          d="M21 71C18 16 125 11 123 71C122 92 110 96 103 106C90 127 53 127 41 106C34 95 21 91 21 71Z"
        />
        <Ellipse cx={72} cy={69} rx={43} ry={30} fill="#FFF1DE" stroke="none" />
        <Path d="M39 99Q72 110 105 99L102 106Q72 116 42 106Z" fill="#54DDC5" />
        <Path d="M72 96L76 103L83 105L76 110L72 117L68 110L61 105L68 103Z" fill="#FFD25C" />
        {[1, -1].map((n) => (
          <G key={n} transform={n === 1 ? '' : 'translate(144 0) scale(-1 1)'}>
            <Ellipse cx={55} cy={66} rx={11} ry={14} fill="#432054" />
            <Circle cx={51} cy={61} r={4.5} fill="white" stroke="none" />
            <Circle cx={59} cy={72} r={2.5} fill="#FFD27B" stroke="none" />
            <Ellipse cx={40} cy={78} rx={6} ry={3} fill="#FF8697" stroke="none" />
            <Ellipse cx={23} cy={89} rx={11} ry={10} fill="#FF9EB9" />
          </G>
        ))}
        <Path d="M63 81Q72 85 81 81Q72 98 63 81Z" fill="#FB5776" />
        <Path d="M72 14L77 27L89 31L77 36L72 48L67 36L55 31L67 27Z" fill="#FFD458" />
      </G>
    </Svg>
  )
}
