import { LinearGradient } from 'expo-linear-gradient'
import React from 'react'
import { ImageBackground, View } from 'react-native'
import { names } from '../model'
import { Icon, Mascot, Tap, Txt, accents, purple, rooms } from '../ui'

import { useSession } from '../hooks/useSession'
import { games } from '../model'
export function Games() {
  const { setPlaying, go, words } = useSession()
  return (
    <>
      {names.map((n, i) => (
        <Tap
          onPress={() => {
            setPlaying(i)
            go('game')
          }}
          key={n}
          style={{ borderRadius: 26, overflow: 'hidden' }}
        >
          <ImageBackground source={rooms[i]} style={{ width: '100%', height: 168 }}>
            <LinearGradient
              colors={['#211638E6', '#25144088', 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flexDirection: 'row', flex: 1, paddingStart: 19, alignItems: 'center' }}
            >
              <View style={{ flex: 1, gap: 6 }}>
                <Txt font="Bold" color={accents[i]} size={15}>
                  {n}
                </Txt>
                <Txt color="white" font="Round" size={24}>
                  {words[games[i]]}
                </Txt>
                <View
                  style={{
                    alignSelf: 'flex-start',
                    borderRadius: 22,
                    marginTop: 5,
                    paddingHorizontal: 18,
                    paddingVertical: 8,
                    backgroundColor: 'white',
                  }}
                >
                  <Icon n="play" color={purple} fill={purple} size={19} />
                </View>
              </View>
              <Mascot who={i} size={153} motion={i === 1 ? 2 : 0} />
            </LinearGradient>
          </ImageBackground>
        </Tap>
      ))}
    </>
  )
}
