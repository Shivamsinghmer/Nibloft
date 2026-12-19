import React from 'react'
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { games, names } from '../model'
import { Icon, Mascot, Tap, Txt, accents, inks, tints, line, rooms, useTheme } from '../ui'
import { DailyGame } from './Pairs'
import { useSession } from '../hooks/useSession'

export function Games() {
  const { setPlaying, go, words, who, name, t } = useSession()
  const { mature, rtl } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const tight = width < 370 || fontScale > 1.2
  const order = [who, ...[0, 1, 2].filter((i) => i !== who)]
  return (
    <>
      <DailyGame />
      {order.map((i, j) => {
        const companion = i === who ? name : names[i]
        const featured = j === 0 && !mature
        const dark = !mature
        const size = featured ? (tight ? 116 : 144) : mature ? (tight ? 80 : 100) : tight ? 98 : 126
        return (
          <Tap
            key={i}
            label={companion + ' · ' + words[games[i]]}
            onPress={() => {
              setPlaying(i)
              go('game')
            }}
            style={{
              borderRadius: mature ? 22 : 29,
              overflow: 'hidden',
              backgroundColor: dark ? '#272248' : 'white',
              borderColor: line,
              borderWidth: dark ? 0 : 1,
            }}
          >
            <View
              style={{
                width: '100%',
                minHeight: featured ? 188 : mature ? 128 : 157,
                flexDirection: 'row',
                padding: 14,
                alignItems: 'center',
              }}
            >
              {mature ? (
                <View
                  style={{
                    position: 'absolute',
                    end: -20,
                    top: -10,
                    bottom: -10,
                    width: size + 45,
                    borderRadius: size,
                    backgroundColor: tints[i],
                  }}
                />
              ) : (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Image source={rooms[i]} style={{ width: '100%', height: '100%' }} />
                  <LinearGradient
                    colors={['#211638F2', '#251440BB', 'transparent']}
                    start={{ x: rtl ? 1 : 0, y: 0 }}
                    end={{ x: rtl ? 0 : 1, y: 0 }}
                    style={StyleSheet.absoluteFill}
                  />
                </View>
              )}
              <View style={{ flex: 1, gap: 7, paddingStart: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon n={games[i]} size={17} color={dark ? accents[i] : inks[i]} />
                  <Txt font="Bold" size={14} color={dark ? accents[i] : inks[i]}>
                    {companion}
                  </Txt>
                </View>
                <Txt color={dark ? 'white' : undefined} font="Round" size={featured ? 24 : mature ? 19 : 22}>
                  {words[games[i]]}
                </Txt>
                <View
                  style={{
                    alignSelf: 'flex-start',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: dark ? 'white' : tints[i],
                    borderRadius: 19,
                    paddingHorizontal: 13,
                    paddingVertical: 8,
                    marginTop: 4,
                  }}
                >
                  <Icon n="play" size={16} color={inks[i]} fill={inks[i]} />
                  <Txt size={14} font="Bold" color={inks[i]} style={{ flexShrink: 1 }}>
                    {t('Play')}
                  </Txt>
                </View>
              </View>
              <Mascot who={i} size={size} motion={featured ? 2 : 0} still={mature && !featured} />
            </View>
          </Tap>
        )
      })}
    </>
  )
}
