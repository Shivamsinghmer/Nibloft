import { LinearGradient } from 'expo-linear-gradient'
import React, { useEffect, useState } from 'react'
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native'
import { VoiceCall } from '../components/VoiceCall'
import { HomeRoom } from '../components/HomeRoom'
import { RoomPicker } from '../components/RoomPicker'
import { salutation } from '../services/day'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSession } from '../hooks/useSession'
import { followPrompt } from '../services/recall'
import { reactionLine, type Reaction } from '../three/homeReactions'
import { homeRooms } from '../model'
import {
  accents,
  Action,
  Enter,
  sub,
  line as divider,
  tints,
  Icon,
  inks,
  Mascot,
  purple,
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
function Bubble({ who, text, onSound }: { who: number; text: string; onSound: () => void }) {
  const { t } = useTheme()
  const { open, name } = useSession()
  return (
    <View style={[s.wrap, { alignItems: 'center', maxWidth: 460 }]}>
      <View
        style={[
          s.shadow,
          {
            backgroundColor: '#FFFDF8',
            borderRadius: 24,
            width: '100%',
            paddingTop: 5,
            paddingBottom: 15,
            paddingHorizontal: 18,
          },
        ]}
      >
        <View style={s.between}>
          <Tap
            onPress={() => open('buddy')}
            label={t('Change companion')}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Icon n={['bolt', 'spark', 'heart'][who]} color={inks[who]} fill={accents[who]} size={21} />
            <Txt font="Round" size={20} style={{ marginHorizontal: 6 }}>
              {name}
            </Txt>
            <Icon n="down" color={inks[who]} size={16} />
          </Tap>
          <Tap
            label={t('Read aloud')}
            onPress={onSound}
            style={[s.tile, { backgroundColor: tints[who], borderRadius: 22 }]}
          >
            <Icon n="hear" color={inks[who]} />
          </Tap>
        </View>
        <Enter key={text}>
          <Txt size={16} font="Bold">
            {text}
          </Txt>
        </Enter>
      </View>
      <View
        style={{
          width: 18,
          height: 18,
          borderBottomRightRadius: 4,
          marginTop: -11,
          zIndex: 10,
          elevation: 5,
          shadowColor: 'transparent',
          transform: [{ rotate: '45deg' }],
          backgroundColor: '#FFFDF8',
        }}
      />
    </View>
  )
}
export function Home({
  prefs,
  update,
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
  const { t, mature } = useTheme(),
    inset = useSafeAreaInsets(),
    { height, width } = useWindowDimensions()
  const [response, reactTo] = useState<{ beat: number; reaction: Reaction }>()
  const beat = response?.beat ?? 0
  const { who } = prefs
  const [preview, setPreview] = useState<number>()
  const saved = homeRooms(prefs.homeRooms)
  const currentRoom = prefs.dash ? (prefs.dashRoom ?? 5) : prefs.lumi ? (prefs.lumiRoom ?? 3) : saved[who]
  const room = preview ?? currentRoom
  const {
    briefing,
    recall,
    resumeMemory,
    listening,
    waiting,
    busy,
    work,
    lang,
    locale,
    name,
    nextHomeReaction,
    speakReaction,
  } = useSession()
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
  const small = height < 760
  const avatar = prefs.dash ? 4 : prefs.lumi ? 3 : who
  const lineFor = (r: Reaction) => reactionLine(avatar, r, lang, locale)
  const line = response ? lineFor(response.reaction) : ''
  useEffect(() => {
    reactTo(undefined)
  }, [avatar, lang])
  useEffect(() => {
    if (beat) {
      const timer = setTimeout(() => reactTo(undefined), 3600)
      return () => clearTimeout(timer)
    }
  }, [beat])
  const { first, total, overdue } = briefing.today
  const hello = salutation(briefing.now, t)
  const intro = line
    ? line
    : morning && first && prompt.length > 78
      ? hello + '! ' + t('My tasks') + ' · ' + total
      : prompt || greeting
  const play = () =>
    line && response
      ? speakReaction(avatar, response.reaction.move, line, false)
      : prompt
        ? talk(prompt)
        : speak(who, 2)
  const respond = (reaction: Reaction) => {
    reactTo((v) => ({ beat: (v?.beat ?? 0) + 1, reaction }))
    if (!listening && !waiting) speakReaction(avatar, reaction.move, lineFor(reaction))
  }
  const canvas = 390
  const size = Math.min(width * 0.49, height * 0.245, 252)
  const companion = (
    <Mascot
      model
      who={who}
      size={canvas}
      beat={beat}
      motion={beat ? 4 : follow ? 5 : 0}
      controls={{
        label: t('Tap to say hello'),
        verticalScroll: true,
        tap: (x, y) => respond(nextHomeReaction(avatar, x, y)),
        reaction: response?.reaction,
        hold: () => go('game'),
      }}
    />
  )
  const fourControls = !mature && !morning
  const top = (
    <View style={[s.between, s.wrap, { paddingTop: inset.top + 8, marginBottom: small ? 6 : 12 }]}>
      <Image source={light} style={[s.logo, { width: mature ? 110 : 124, flexShrink: 1, marginEnd: 8 }]} />
      <View style={{ flexDirection: 'row', gap: width < 370 ? 4 : 8 }}>
        {fourControls && (
          <Round icon="sunrise" label={briefing.labels[0]} onPress={() => open('brief')} glass />
        )}
        <RoomPicker
          room={room}
          lang={lang}
          compact={width < (fourControls ? 420 : 360)}
          visible={preview !== undefined}
          preview={setPreview}
          save={() => {
            if (prefs.dash) update({ dashRoom: room })
            else if (prefs.lumi) update({ lumiRoom: room })
            else if (room !== saved[who]) update({ homeRooms: saved.map((id, i) => (i === who ? room : id)) })
            setPreview(undefined)
          }}
        />
        <Round
          icon={prefs.sound ? 'hear' : 'mute'}
          label={t(prefs.sound ? 'Mute' : 'Sound on')}
          onPress={() => open('sound')}
          glass
        />
        <Round label={t('Settings')} icon="gear" glass onPress={() => open('settings')} />
      </View>
    </View>
  )
  const moods = (
    <>
      <View style={s.between}>
        <Txt font="Round" size={mature ? 18 : 22} style={{ flex: 1 }}>
          {t('How are you feeling?')}
        </Txt>
        <Tap
          onPress={() => open('moods')}
          label={t('See all')}
          style={{ paddingVertical: 10, paddingStart: 6, maxWidth: '40%' }}
        >
          <Txt font="Bold" color={purple} size={14} style={{ flexShrink: 1 }}>
            {t('See all')}
          </Txt>
          <Icon n="next" size={16} color={purple} />
        </Tap>
      </View>
      <MoodRow choose={choose} />
    </>
  )
  const date = new Date(briefing.now).toLocaleDateString(locale === 'auto' ? undefined : locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
  const question = line
    ? line
    : follow && !morning
      ? prompt
      : t(['What’s next?', 'What would help?', 'What’s on your mind?'][who])
  const greetingCard = (
    <View style={{ gap: small ? 7 : 12 }}>
      <Txt size={14} color="#E5E0FF" font="Bold">
        {date}
      </Txt>
      <Txt
        size={Math.min(38, width * 0.089)}
        adjustsFontSizeToFit
        numberOfLines={2}
        textBreakStrategy="simple"
        font="Bold"
        color="white"
        style={{ letterSpacing: -0.9 }}
      >
        {lang === 1 ? hello.replace(' ', '\n') : hello}
      </Txt>
      <Tap
        label={t('Change companion') + ' · ' + name}
        onPress={() => open('buddy')}
        style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 }}
      >
        <Icon n={['bolt', 'spark', 'heart'][who]} color={accents[who]} fill={accents[who]} size={18} />
        <Txt size={16} color="white" font="Bold" style={{ marginHorizontal: 6 }}>
          {name}
        </Txt>
        <Icon n="down" size={16} color="white" />
      </Tap>
    </View>
  )
  return (
    <HomeRoom
      previewing={preview !== undefined}
      room={room}
      beat={beat}
      checkIn={() => open('moods')}
      chat={() => go('chat')}
      compact={size}
      canvas={canvas}
      top={top}
      companion={companion}
      greeting={greetingCard}
      bubble={<Bubble who={who} text={intro} onSound={play} />}
    >
      {mature ? (
        <View style={[s.wrap, { gap: small ? 14 : 20, flexGrow: 1, justifyContent: 'space-evenly' }]}>
          <View style={{ gap: 12 }}>
            <View style={s.between}>
              <Enter key={question} style={{ flex: 1 }}>
                <Txt font="Bold" size={23} style={{ letterSpacing: -0.5 }}>
                  {question}
                </Txt>
              </Enter>
              <Tap label={t('Read aloud')} onPress={line ? play : () => talk(question)} style={s.tile}>
                <Icon n="hear" color={purple} />
              </Tap>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Tap onPress={() => go('chat')} style={{ flex: 1 }}>
                <LinearGradient
                  colors={['#764FE2', '#5635C2']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.start}
                >
                  <Icon n="chat" color="white" />
                  <Txt color="white" font="Bold" size={16} center style={{ flexShrink: 1 }}>
                    {t('Start chatting')}
                  </Txt>
                </LinearGradient>
              </Tap>
              <VoiceCall home disabled={waiting || busy || !!work} />
            </View>
          </View>
          {follow && !morning && (
            <View style={s.between}>
              <Tap style={{ flex: 1 }} onPress={() => resumeMemory(follow.at)}>
                <Icon n="bookmark" size={18} color={purple} />
                <Txt size={15} style={{ flex: 1, marginHorizontal: 8 }} numberOfLines={2}>
                  {linked?.name ?? follow.text}
                </Txt>
                <Icon n="next" size={16} />
              </Tap>
              <Round icon="close" label={t('Cancel')} onPress={recall.dismiss} />
            </View>
          )}
          <View style={styles.agenda}>
            <View style={s.between}>
              <Tap
                onPress={() => go('day')}
                style={{ minHeight: 44, justifyContent: 'center', maxWidth: '45%' }}
              >
                <Txt font="Bold" size={18} style={{ flexShrink: 1 }}>
                  {t('My day')}
                </Txt>
                {!!total && (
                  <Txt font="Bold" size={14} color={purple} style={{ marginStart: 8 }}>
                    {total}
                  </Txt>
                )}
              </Tap>
              <Tap
                onPress={() => open('brief')}
                style={{ maxWidth: '55%', justifyContent: 'center', minHeight: 44 }}
              >
                <Icon n="sunrise" size={18} color={purple} />
                <Txt color={purple} font="Bold" size={13} style={{ marginHorizontal: 5, flexShrink: 1 }}>
                  {briefing.labels[0]}
                </Txt>
                <Icon n="next" size={14} color={purple} />
              </Tap>
            </View>
            <Tap
              onPress={() => go('day')}
              style={{ paddingVertical: 12, borderTopColor: divider, borderTopWidth: 1 }}
            >
              <View style={[s.tile, { backgroundColor: tints[who] }]}>
                <Icon n={first?.due ? 'clock' : first ? 'list' : 'plus'} color={inks[who]} />
              </View>
              <View style={{ flex: 1, marginHorizontal: 12, gap: 3 }}>
                <Txt size={16} font="Bold">
                  {first?.name ?? t('Add a task')}
                </Txt>
                {first?.due ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                    {!!overdue.length && (
                      <Txt font="Bold" size={12} color="#A54529">
                        {briefing.labels[4]}
                      </Txt>
                    )}
                    <Due due={first.due} daily={first.daily} />
                  </View>
                ) : (
                  !first && (
                    <Txt size={14} color={sub}>
                      {t('Nothing planned yet')}
                    </Txt>
                  )
                )}
              </View>
              <Icon n="next" color={sub} size={18} />
            </Tap>
          </View>
          <View style={{ gap: 6 }}>{moods}</View>
        </View>
      ) : (
        <View style={{ flexGrow: 1, justifyContent: 'space-evenly' }}>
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
                <Round
                  icon="close"
                  size={35}
                  label={t('Cancel') + ' · ' + t('Today')}
                  onPress={recall.dismiss}
                />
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
              {moods}
              <Action text={t('Start chatting')} icon="chat" onPress={() => go('chat')} />
            </View>
          </View>
        </View>
      )}
    </HomeRoom>
  )
}
const styles = StyleSheet.create({
  start: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agenda: {
    backgroundColor: 'white',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: divider,
    paddingHorizontal: 16,
    paddingTop: 5,
    paddingBottom: 3,
  },
})
