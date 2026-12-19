import { Dash } from './Dash'
import { Lumi } from './Lumi'
import { Portrait } from './ModelView'
import React from 'react'
import { View } from 'react-native'
import { study } from '../data/catalog'
import { colours, moods, names, voices } from '../model'
import { Icon, ink, inks, line, purple, Row, styles as s, sub, Tap, tints, Txt, useTheme } from '../ui'

export function MoodRow({ choose, all = false }: { choose: (i: number) => void; all?: boolean }) {
  const { t, mature } = useTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 20 }}>
      {moods.slice(0, all ? 10 : 5).map((m, i) => (
        <Tap label={t(m)} key={m} onPress={() => choose(i)} style={{ width: '20%' }}>
          <View style={{ alignItems: 'center', gap: 5 }}>
            <View
              style={{
                height: 44,
                width: 44,
                borderRadius: 23,
                backgroundColor: mature ? colours[i] + '4D' : colours[i],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                n={m.toLowerCase()}
                color={mature ? ['#995510', '#156959', '#265BA1', '#6141A4', '#A53B2F'][i % 5] : ink}
                size={mature ? 28 : 50}
                weight={mature ? 1.7 : 1.55}
              />
            </View>
            <Txt center font="Bold" size={12} numberOfLines={2} adjustsFontSizeToFit>
              {t(m)}
            </Txt>
          </View>
        </Tap>
      ))}
    </View>
  )
}
export function Stages({
  choose,
  current,
  grid = false,
}: {
  choose: (i: number) => void
  current: number
  grid?: boolean
}) {
  const { t } = useTheme()
  if (grid)
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {study.routes.map((r, i) => (
          <Tap
            key={i}
            onPress={() => choose(i)}
            selected={i === current}
            style={{
              width: '48.6%',
              padding: 12,
              borderRadius: 21,
              backgroundColor: i === current ? '#EEE8FF' : 'white',
              borderWidth: 1.5,
              borderColor: i === current ? purple : line,
            }}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <View style={[s.between, { marginBottom: 3 }]}>
                <View
                  style={{
                    width: 33,
                    height: 33,
                    backgroundColor: tints[i % 3],
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon n={r[2]} size={21} color={inks[i % 3]} />
                </View>
                {i === current && <Icon n="check" color={purple} />}
              </View>
              <Txt size={16} font="Bold">
                {t(r[0])}
              </Txt>
              <Txt color={sub} size={13}>
                {t(r[1])}
              </Txt>
            </View>
          </Tap>
        ))}
      </View>
    )
  return (
    <>
      {study.routes.map((r, i) => (
        <Row
          key={i}
          title={t(r[0])}
          subtext={t(r[1])}
          icon={r[2]}
          tone={i % 3}
          chosen={i === current}
          onPress={() => choose(i)}
        />
      ))}
    </>
  )
}
export function BuddyList({
  current,
  choose,
  bonus,
}: {
  current: number
  choose: (i: number) => void
  bonus?: boolean
}) {
  const { t } = useTheme()
  return (
    <>
      {bonus !== undefined && (
        <Row
          title="Lumi  ·  PRO"
          subtext={t('Creative, curious and playful')}
          chosen={current === 3}
          lead={
            <View style={{ borderRadius: 18, backgroundColor: '#FFE3EC' }}>
              <Lumi size={61} />
            </View>
          }
          onPress={() => choose(3)}
        />
      )}
      {bonus !== undefined && (
        <Row
          title="Dash  ·  PRO"
          subtext={t('Bold, sporty and adventurous')}
          chosen={current === 4}
          lead={
            <View style={{ borderRadius: 18, backgroundColor: '#DCEEFF' }}>
              <Dash size={61} />
            </View>
          }
          onPress={() => choose(4)}
        />
      )}
      {names.map((n, i) => (
        <Row
          key={n}
          title={n}
          subtext={t(voices[i])}
          chosen={i === current}
          lead={
            <View style={{ borderRadius: 18, backgroundColor: tints[i] }}>
              <Portrait who={i} size={61} />
            </View>
          }
          onPress={() => choose(i)}
        />
      ))}
    </>
  )
}
