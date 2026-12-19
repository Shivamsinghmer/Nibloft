import React, { useRef, useState } from 'react'
import { Animated, View, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tabs } from '../services/motion'
import { scrolling, useSelection } from './Motion'
import { Icon, line, paper, purple, Round, styles as s, sub, Tap, Txt, useTheme } from '../ui'

export function Dock({ current, go }: { current: string; go: (s: string) => void }) {
  const { t, mature } = useTheme(),
    pad = useSafeAreaInsets()
  const [width, measure] = useState(0)
  const step = width / tabs.length
  const index = tabs.indexOf(current)
  const transform = useSelection(index, step, true)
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
              transform,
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

// The title contracts into a pinned toolbar. No JS work per scroll frame.
export function SectionPage({
  title,
  settings,
  children,
}: {
  title: string
  settings: () => void
  children: React.ReactNode
}) {
  const { t, rtl, still } = useTheme()
  const pad = useSafeAreaInsets()
  const y = useRef(new Animated.Value(0)).current
  const [height, measure] = useState(72)
  const range = (end: number, span = 56) =>
    y.interpolate({
      inputRange: [0, span],
      outputRange: [0, end],
      extrapolate: 'clamp',
    })
  const lift = still ? 0 : range(-18)
  return (
    <View style={{ flex: 1 }}>
      <Animated.ScrollView
        {...scrolling}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true })}
        contentContainerStyle={[s.wrap, { gap: 13, paddingTop: height + pad.top, paddingBottom: 26 }]}
      >
        {children}
      </Animated.ScrollView>
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          width: '100%',
          paddingTop: pad.top,
          backgroundColor: paper,
          transform: [{ translateY: lift }],
        }}
      >
        <Animated.View
          onLayout={(e) => measure(e.nativeEvent.layout.height)}
          style={[
            s.wrap,
            s.between,
            { paddingTop: 12, paddingBottom: 16, transform: [{ translateY: still ? 0 : range(10) }] },
          ]}
        >
          <Animated.View
            style={{
              flex: 1,
              transformOrigin: rtl ? 'right center' : 'left center',
              transform: [
                {
                  scale: still
                    ? 1
                    : y.interpolate({ inputRange: [0, 56], outputRange: [1, 0.72], extrapolate: 'clamp' }),
                },
              ],
            }}
          >
            <Txt size={33} font="Round" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
              {title}
            </Txt>
          </Animated.View>
          <Round icon="gear" label={t('Settings')} onPress={settings} />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 0,
            width: '100%',
            height: StyleSheet.hairlineWidth,
            backgroundColor: line,
            opacity: range(1, 18),
          }}
        />
      </Animated.View>
    </View>
  )
}
