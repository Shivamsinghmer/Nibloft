import { LinearGradient } from 'expo-linear-gradient'
import React, { useEffect, useState } from 'react'
import { Image, ImageBackground, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSession } from '../hooks/useSession'
import { followPrompt } from '../services/recall'
import { names } from '../model'
import {
  accents,
  Action,
  Icon,
  inks,
  Mascot,
  purple,
  rooms,
  Round,
  styles as s,
  Tap,
  Txt,
  useTheme,
} from '../ui'
const light = require('../../assets/light.png')

import { MoodRow } from '../components/Choices'
import { Due } from '../components/AgentCard'
import type { CompanionFlow as Flow } from '../types'
export function Bubble({ who, text, onSound }: { who: number; text: string; onSound: () => void }) {
  const { t } = useTheme()
  return (
    <View style={[s.wrap, { alignItems: 'center', maxWidth: 460 }]}>
      <View
        style={[
          s.shadow,
          {
            backgroundColor: '#FFFDF8',
            borderRadius: 25,
            width: '100%',
            paddingVertical: 13,
            paddingHorizontal: 18,
            gap: 5,
          },
        ]}
      >
        <View style={s.between}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon n={['bolt', 'spark', 'heart'][who]} color={inks[who]} fill={accents[who]} size={21} />
            <Txt font="Round" size={22}>
              {names[who]}
            </Txt>
          </View>
          <Round label={t('Read aloud')} icon="hear" onPress={onSound} size={37} />
        </View>
        <Txt size={18} font="Bold" style={{ paddingBottom: 5 }}>
          {text}
        </Txt>
      </View>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 4,
          marginTop: -13,
          zIndex: 10,
          elevation: 6,
          transform: [{ rotate: '45deg' }],
          backgroundColor: '#FFFDF8',
        }}
      />
    </View>
  )
}
export function Home({
  prefs,
  open,
  speak,
  greeting,
  choose,
  go,
  game,
  talk,
}: {
  greeting: string
  choose: (i: number) => void
  go: (s: string) => void
  game: string
  talk: (text: string) => void
} & Flow) {
  const { t } = useTheme(),
    inset = useSafeAreaInsets(),
    { height, width } = useWindowDimensions()
  const [beat, setBeat] = useState(0)
  const { who } = prefs
  const { briefing, recall, resumeMemory, listening, waiting, lang } = useSession()
  const suggestion = !listening && !waiting && !beat && height > 610 ? recall.suggestion : undefined
  const follow = suggestion?.note
  const linked = suggestion?.task
  const morning = briefing.morning && !listening && !waiting
  const now = Date.now()
  const prompt = morning
    ? briefing.summary
    : follow
      ? followPrompt(follow, who, lang, t, now, !!linked?.due && linked.due > now)
      : ''
  const [space, setSpace] = useState(height * 0.36)
  const small = height < 760
  const line = beat
    ? [
        ['High five!', 'Want to share a little win?'],
        ['What would you name this place?', 'Tell me more.'],
        ['I spotted a star just for you.', 'Want to talk about it?'],
      ][who][(beat - 1) % 2]
    : ''
  useEffect(() => {
    if (beat) {
      const timer = setTimeout(() => setBeat(0), 3600)
      return () => clearTimeout(timer)
    }
  }, [beat])
  const size = Math.max(1, Math.min(space * 1.12, width * 0.92, 415))
  return (
    <ImageBackground source={rooms[who]} style={{ flex: 1 }}>
      <LinearGradient
        colors={['#21124685', 'transparent', 'transparent', '#2718424A']}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[s.between, s.wrap, { paddingTop: inset.top + 10, marginBottom: small ? 12 : 20 }]}>
        <Image source={light} style={[s.logo, width < 350 && { width: 98 }]} />
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Round icon="sunrise" label={briefing.labels[0]} onPress={() => open('brief')} glass />
          <Round
            icon={prefs.sound ? 'hear' : 'mute'}
            label={t(prefs.sound ? 'Mute' : 'Sound on')}
            onPress={() => open('sound')}
            glass
          />
          <Round label={t('Settings')} icon="gear" glass onPress={() => open('settings')} />
        </View>
      </View>
      <Bubble
        who={who}
        text={line ? t(line) : prompt.length > 88 ? prompt.slice(0, 85) + '…' : prompt || greeting}
        onSound={() => (line ? talk(t(line)) : prompt ? talk(prompt) : speak(who, 2))}
      />
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        onLayout={(e) => setSpace(e.nativeEvent.layout.height)}
      >
        <Mascot
          model
          who={who}
          size={size}
          beat={beat}
          motion={beat ? [1, 3, 4][(beat - 1) % 3] : follow ? 5 : 0}
          controls={{
            label: t('Tap to say hello'),
            tap: () => setBeat((v) => v + 1),
            hold: () => go('game'),
          }}
        />
      </View>
      {morning ? (
        <Tap
          style={[
            s.shadow,
            {
              backgroundColor: '#FFF8DF',
              alignSelf: 'center',
              paddingHorizontal: 18,
              paddingVertical: 12,
              borderRadius: 26,
              marginBottom: 16,
            },
          ]}
          onPress={() => open('brief')}
        >
          <Icon n="sunrise" color="#995704" size={22} />
          <Txt font="Bold" size={15} style={{ marginHorizontal: 8 }}>
            {briefing.labels[0]}
          </Txt>
          <Icon n="next" size={17} />
        </Tap>
      ) : follow ? (
        <View style={[s.wrap, { marginBottom: small ? 10 : 16 }]}>
          <View
            style={[
              s.shadow,
              s.between,
              { backgroundColor: '#FFFDF8', borderRadius: 22, padding: 10, gap: 8 },
            ]}
          >
            <Tap style={{ flex: 1, paddingHorizontal: 4 }} onPress={() => resumeMemory(follow.at)}>
              <Icon n={linked ? 'clock' : 'bookmark'} size={20} color={inks[who]} />
              <View style={{ flex: 1, marginHorizontal: 10, gap: 2 }}>
                <Txt color={inks[who]} size={13} font="Bold">
                  {t(linked ? 'My day' : 'A quick check-in')}
                </Txt>
                <Txt font="Bold" size={15} numberOfLines={2}>
                  {linked?.name ?? follow.text}
                </Txt>
                {linked?.due && <Due due={linked.due} />}
              </View>
              <Icon n="next" size={17} color={purple} />
            </Tap>
            <Round icon="close" size={35} label={t('Cancel') + ' · ' + t('Today')} onPress={recall.dismiss} />
          </View>
        </View>
      ) : (
        <Tap
          style={[
            s.shadow,
            {
              alignSelf: 'center',
              marginBottom: small ? 13 : 19,
              paddingHorizontal: 17,
              minHeight: 43,
              justifyContent: 'center',
              borderRadius: 23,
              backgroundColor: '#FFFCF3',
              borderBottomWidth: 3,
              borderBottomColor: '#E6D7F0',
            },
          ]}
          onPress={() => go('game')}
        >
          <Icon n={['bolt', 'page', 'star'][who]} fill={accents[who]} size={20} />
          <Txt font="Bold" size={14} style={{ marginHorizontal: 8 }}>
            {game}
          </Txt>
          <Icon n="next" size={16} />
        </Tap>
      )}
      <View style={[s.paper, { paddingTop: small ? 14 : 20, paddingBottom: small ? 10 : 16 }]}>
        <View style={[s.wrap, { gap: small ? 12 : 16 }]}>
          <View style={s.between}>
            <Txt font="Round" size={22} style={{ flex: 1 }}>
              {t('How are you feeling?')}
            </Txt>
            <Tap onPress={() => open('moods')} label={t('See all')} style={{ padding: 5 }}>
              <Txt font="Bold" color={purple} size={14}>
                {t('See all')}
              </Txt>
            </Tap>
          </View>
          <MoodRow choose={choose} />
          <Action text={t('Start chatting')} icon="chat" onPress={() => go('chat')} />
        </View>
      </View>
    </ImageBackground>
  )
}
