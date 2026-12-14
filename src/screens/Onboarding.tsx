import { LinearGradient } from 'expo-linear-gradient'
import React, { useState } from 'react'
import { Image, ImageBackground, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { languages } from '../data/catalog'
import { names } from '../model'
import {
  Action,
  Cast,
  Enter,
  Icon,
  loft,
  Mascot,
  purple,
  rooms,
  Round,
  styles as s,
  sub,
  Tap,
  Txt,
  useTheme,
} from '../ui'
const light = require('../../assets/light.png')

import { BuddyList, Stages } from '../components/Choices'
import type { CompanionFlow as Flow } from '../types'
export function Intro({
  prefs,
  update,
  open,
  speak,
  step,
  next,
}: { step: number; next: (n: number) => void } & Flow) {
  const { t } = useTheme(),
    { width, height } = useWindowDimensions(),
    inset = useSafeAreaInsets()
  const who = prefs.who
  const [effect, set] = useState(0)
  const hero =
    step === 0
      ? Math.min(height * 0.545, Math.max(270, height - 363 - inset.bottom))
      : step === 1
        ? Math.min(height * 0.265, 250)
        : Math.min(height * 0.34, 318)
  const compact = height < 730
  function pick(i: number) {
    update({ who: i })
    set((c) => c + 1)
    speak(i, 2)
  }
  return (
    <View style={{ flex: 1 }}>
      <ImageBackground source={step === 2 ? rooms[who] : loft} style={{ height: hero + 34 }}>
        <LinearGradient colors={['#321F6744', 'transparent']} style={StyleSheet.absoluteFillObject} />
        <View style={[s.between, s.wrap, { paddingTop: inset.top + 11 }]}>
          {step ? (
            <Round label={t('Back')} icon="back" glass onPress={() => next(step - 1)} />
          ) : (
            <Image style={s.logo} source={light} />
          )}
          <Tap
            label={t('Change language')}
            style={{
              maxWidth: '55%',
              backgroundColor: '#FFFDFBFA',
              paddingHorizontal: 13,
              height: 42,
              justifyContent: 'center',
              borderRadius: 24,
            }}
            onPress={() => open('language')}
          >
            <Icon n="language" size={18} />
            <Txt style={{ marginHorizontal: 7, flexShrink: 1 }} size={14} font="Bold" numberOfLines={1}>
              {languages[prefs.lang][1]}
            </Txt>
            <Icon n="down" size={15} />
          </Tap>
        </View>
        <View
          style={{ position: 'absolute', bottom: step === 0 ? 40 : 30, width: '100%', alignItems: 'center' }}
        >
          {step === 2 ? (
            <Tap label={names[who]} onPress={() => pick(who)}>
              <Mascot
                who={who}
                motion={effect ? 1 : 0}
                beat={effect}
                size={Math.min(hero * 0.81, width * 0.66)}
              />
            </Tap>
          ) : (
            <Cast width={Math.min(width, hero * (step === 1 ? 1.52 : 1.1))} onPick={(i) => speak(i, 2)} />
          )}
        </View>
      </ImageBackground>
      <View style={[s.paper, { marginTop: -34, flex: 1 }]}>
        <Enter key={step} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={[
              s.wrap,
              {
                flexGrow: 1,
                justifyContent: step ? 'flex-start' : 'center',
                paddingTop: step ? 22 : 18,
                paddingBottom: Math.max(15, inset.bottom + 10),
                gap: 10,
              },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {!step ? (
              <View style={{ gap: compact ? 12 : 17 }}>
                <View
                  style={{
                    alignSelf: 'center',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: '#EDE6FF',
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                    borderRadius: 16,
                  }}
                >
                  <Icon n="spark" color={purple} size={16} />
                  <Txt color={purple} size={12} font="Bold">
                    {t('Your AI companion')}
                  </Txt>
                </View>
                {prefs.lang === 1 ? (
                  <Txt
                    center
                    font="Round"
                    size={compact ? 38 : 46}
                    style={{ lineHeight: compact ? 40 : 48, letterSpacing: -1.2 }}
                  >
                    A little space{'\n'}to{' '}
                    <Txt font="Round" color={purple} size={compact ? 38 : 46}>
                      be you.
                    </Txt>
                  </Txt>
                ) : (
                  <Txt center font="Round" size={36}>
                    {t('A little space to be yourself.')}
                  </Txt>
                )}
                <Txt center color={sub} size={16} style={{ lineHeight: 22, paddingHorizontal: 7 }}>
                  {t('Talk about your day, share a feeling, make a plan or study with an AI companion.')}
                </Txt>
                <Action text={t('Meet my companion')} onPress={() => next(1)} />
                {!compact && (
                  <Txt center color={sub} size={13}>
                    {t('No account needed')}
                  </Txt>
                )}
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: 7, marginBottom: 7 }}>
                  {[1, 2].map((i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        height: 6,
                        borderRadius: 6,
                        backgroundColor: step >= i ? purple : '#E8E1F4',
                      }}
                    />
                  ))}
                </View>
                <Txt font="Round" size={30}>
                  {t(step === 1 ? 'Which stage are you at?' : 'Choose a companion')}
                </Txt>
                <Txt color={sub} size={15} style={{ marginBottom: 6 }}>
                  {t(
                    step === 1
                      ? 'For nursery through Class 5, start with a grown-up.'
                      : 'Tap a companion to hear their voice.',
                  )}
                </Txt>
                {step === 1 ? (
                  <Stages
                    grid
                    current={prefs.level}
                    choose={(level) => {
                      update({ level, year: 0 })
                      next(2)
                    }}
                  />
                ) : (
                  <>
                    <BuddyList current={who} choose={pick} />
                    <View style={{ height: 2 }} />
                    <Action text={t('Let’s go')} onPress={() => update({ ready: true })} />
                  </>
                )}
              </>
            )}
          </ScrollView>
        </Enter>
      </View>
    </View>
  )
}
