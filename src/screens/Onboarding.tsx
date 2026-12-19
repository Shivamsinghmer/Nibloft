import { scrolling, StepTransition, useBoundary } from '../components/Motion'
import { LinearGradient } from 'expo-linear-gradient'
import React, { useState } from 'react'
import {
  Animated,
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Progress, Options } from '../components/StageControls'
import { Horizon } from '../components/Horizon'
import { languages, study } from '../data/catalog'
import { names } from '../model'
import {
  Action,
  Cast,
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
  const lift = useBoundary(hero, Math.min(310, height * 0.36))
  const compact = height < 750
  const mature = step === 2 && prefs.level >= 3
  function pick(i: number) {
    update({ who: i })
    set((c) => c + 1)
    speak(i, 2)
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#342262' }}>
      <ImageBackground
        source={step === 2 ? rooms[who] : loft}
        style={{ position: 'absolute', width: '100%', height: Math.max(hero + 34, height * 0.545 + 34) }}
      >
        {mature && <Horizon who={who} shaded />}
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
              height: 44,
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
      </ImageBackground>
      <Animated.View style={{ height: hero, transform: [{ translateY: lift }] }} pointerEvents="box-none">
        <View
          style={{ position: 'absolute', bottom: step === 0 ? 6 : -4, width: '100%', alignItems: 'center' }}
        >
          {step === 2 ? (
            <Mascot
              controls={{ label: names[who], tap: () => pick(who) }}
              model
              who={who}
              motion={effect ? 1 : 0}
              beat={effect}
              size={Math.min(hero * 0.81, width * 0.66)}
            />
          ) : (
            <Cast width={Math.min(width, hero * (step === 1 ? 1.52 : 1.1))} onPick={(i) => speak(i, 2)} />
          )}
        </View>
      </Animated.View>
      <Animated.View style={[s.paper, { flex: 1, overflow: 'visible', transform: [{ translateY: lift }] }]}>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: '100%',
            width: '100%',
            height: height * 0.36,
            backgroundColor: s.paper.backgroundColor,
          }}
        />
        <StepTransition index={step} style={{ flex: 1 }}>
          <ScrollView
            {...scrolling}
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
                  <Txt center font="Bold" size={compact ? 33 : 39} style={{ letterSpacing: -1 }}>
                    Space to think,{'\n'}talk and plan.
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
                <Progress count={step} total={3} />
                <Txt font="Round" size={mature ? 26 : 28}>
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
                    {prefs.level >= 0 && prefs.level < 5 && (
                      <View style={{ gap: 7 }}>
                        <Txt size={14} color={sub} font="Bold">
                          {t(study.routes[prefs.level][0])}
                        </Txt>
                        <Options
                          labels={study.classes[prefs.level].map((v) => t(v))}
                          index={prefs.year}
                          choose={(year) => update({ year })}
                        />
                      </View>
                    )}
                  </>
                )}
              </>
            )}
          </ScrollView>
          {step === 2 && (
            <View style={[s.wrap, { paddingTop: 8, paddingBottom: Math.max(inset.bottom + 8, 16) }]}>
              <Action
                text={t('Next')}
                icon="arrow"
                onPress={() => update({ ready: true, setup: true, deviceFirst: true })}
              />
            </View>
          )}
        </StepTransition>
      </Animated.View>
    </View>
  )
}
