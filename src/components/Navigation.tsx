import React from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, line, purple, Round, styles as s, sub, Tap, Txt, useTheme } from '../ui'

export function Dock({ current, go }: { current: string; go: (s: string) => void }) {
  const { t } = useTheme(),
    pad = useSafeAreaInsets()
  return (
    <View
      style={{
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderColor: line,
        paddingBottom: Math.max(pad.bottom, 8),
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 600,
          alignSelf: 'center',
          flexDirection: 'row',
          paddingHorizontal: 7,
          paddingTop: 7,
        }}
      >
        {['Home', 'Chat', 'My day', 'Play', 'Study'].map((label, i) => {
          const key = ['home', 'chat', 'day', 'play', 'study'][i],
            on = key === current
          return (
            <Tap key={key} selected={on} onPress={() => go(key)} label={t(label)} style={{ flex: 1 }}>
              <View style={{ alignItems: 'center', gap: 3, flex: 1 }}>
                <View
                  style={{
                    backgroundColor: on ? '#EDE6FF' : 'transparent',
                    borderRadius: 21,
                    paddingHorizontal: 14,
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
                  font="Bold"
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
