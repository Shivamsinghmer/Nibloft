import React, { useEffect, useRef, useState } from 'react'
import { Animated, Easing, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, line, purple, Round, styles as s, sub, Tap, Txt, useTheme } from '../ui'

const tabs = ['home', 'chat', 'day', 'play', 'study']
export function Dock({ current, go }: { current: string; go: (s: string) => void }) {
  const { t, rtl, still, mature } = useTheme(),
    pad = useSafeAreaInsets()
  const [width, measure] = useState(0)
  const step = width / tabs.length
  const index = tabs.indexOf(current)
  const position = useRef(new Animated.Value(index)).current
  useEffect(() => {
    if (still) {
      position.setValue(index)
      return
    }
    const slide = Animated.timing(position, {
      toValue: index,
      duration: 250,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    })
    slide.start()
    return () => slide.stop()
  }, [index, position, still])
  return (
    <View
      style={{
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderColor: line,
        paddingBottom: Math.max(pad.bottom, 6),
        paddingHorizontal: 6,
      }}
    >
      <View
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        style={{
          width: '100%',
          maxWidth: 600,
          alignSelf: 'center',
          flexDirection: 'row',
          paddingVertical: 7,
        }}
      >
        {width > 0 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 7,
              start: 0,
              width: step,
              alignItems: 'center',
              transform: [{ translateX: Animated.multiply(position, rtl ? -step : step) }],
            }}
          >
            <View
              style={{
                height: 32,
                width: Math.min(step - 4, 56),
                borderRadius: 20,
                backgroundColor: mature ? '#EDEAFF' : '#EAE1FF',
              }}
            />
          </Animated.View>
        )}
        {['Home', 'Chat', 'My day', 'Play', 'Study'].map((label, i) => {
          const key = tabs[i],
            on = key === current
          return (
            <Tap key={key} selected={on} onPress={() => go(key)} label={t(label)} style={{ flex: 1 }}>
              <View style={{ alignItems: 'center', gap: 3, flex: 1 }}>
                <View
                  style={{
                    paddingVertical: 5,
                  }}
                >
                  <Icon
                    n={['home', 'chat', 'plan', 'game', 'book'][i]}
                    size={22}
                    color={on ? purple : '#796E90'}
                    weight={on ? 2.35 : 1.8}
                  />
                </View>
                <Txt
                  font={on ? 'Bold' : 'Body'}
                  color={on ? purple : sub}
                  size={12}
                  center
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {t(label)}
                </Txt>
              </View>
            </Tap>
          )
        })}
      </View>
    </View>
  )
}

export function Header({ title, settings }: { title: string; settings: () => void }) {
  const { t } = useTheme(),
    pad = useSafeAreaInsets()
  return (
    <View style={[s.wrap, s.between, { paddingTop: pad.top + 12, paddingBottom: 16 }]}>
      <Txt size={33} font="Round" style={{ flex: 1 }}>
        {title}
      </Txt>
      <Round icon="gear" label={t('Settings')} onPress={settings} />
    </View>
  )
}
