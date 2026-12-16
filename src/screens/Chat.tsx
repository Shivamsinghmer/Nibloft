import { showStarters, actionReply } from '../services/actionReply'
import { AppMarks, marksIn } from '../components/AppMarks'
import { Thinking } from '../components/WorkActivity'
import { RecentCall } from '../components/CallNotes'
import { Bookmark, RecallChip, FollowUp } from '../components/Recollections'
import { AgentCard } from '../components/AgentCard'
import { VoiceMeter } from '../components/VoiceMeter'
import { VoiceInput } from '../components/VoiceInput'
import { VoiceCall } from '../components/VoiceCall'
import React, { useRef, useState } from 'react'
import { ImageBackground, useWindowDimensions, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { type Message } from '../model'
import {
  Enter,
  Icon,
  Mascot,
  Round,
  Tap,
  Txt,
  ink,
  line,
  purple,
  rooms,
  styles as s,
  sub,
  tints,
} from '../ui'

import { useSession } from '../hooks/useSession'
export function Chat() {
  const {
    prefs,
    recall,
    reduce,
    typing,
    level,
    who,
    open,
    go,
    t,
    greeting,
    name,
    example,
    language,
    speak,
    say,
    speakReply,
    regional,
    canPlan,
    panel,
    messages,
    draft,
    write,
    listening,
    listen,
    live,
    connecting,
    waiting,
    send,
    planning,
    planMode,
    stopRun,
    work,
    stop,
    busy,
  } = useSession()
  const [capturing, setCapturing] = useState(false)
  const input = useRef<TextInput>(null)
  const log = useRef<ScrollView>(null)
  const pad = useSafeAreaInsets()

  const { height } = useWindowDimensions()
  const motion =
    planning || work ? 5 : capturing || listening ? 2 : waiting ? 5 : (messages.at(-1)?.motion ?? 0)
  const sceneHeight = typing
    ? Math.max(64, Math.min(94, height * 0.114))
    : Math.min(messages.length ? 156 : 182, height * 0.225)
  const starters = showStarters(level, messages.length)
  const opening: Message = { text: greeting, mine: false, scene: 2 }
  return (
    <View style={{ flex: 1 }}>
      <View style={[s.wrap, s.between, { paddingTop: pad.top + 8, paddingBottom: 12 }]}>
        <Tap onPress={() => go('home')} label={t('Back')} style={s.tile}>
          <Icon n="back" />
        </Tap>
        <Tap onPress={() => open('buddy')} style={{ flex: 1 }}>
          <View style={[s.tile, { backgroundColor: tints[who] }]}>
            <Mascot who={who} size={49} motion={motion} beat={messages.length} />
          </View>
          <View style={{ flex: 1, marginStart: 11 }}>
            <Txt font="Round" size={23}>
              {name}
            </Txt>
            <Txt color={sub} numberOfLines={1} size={12}>
              {live ? t('Live replies') : connecting ? t('Connecting') + '…' : t('Offline replies')} ·{' '}
              {language[1]}
            </Txt>
          </View>
        </Tap>
        {level >= 5 && regional && !panel && ['en-IN', 'hi-IN', 'hinglish', 'auto'].includes(language[0]) && (
          <VoiceCall disabled={waiting || capturing || busy || !!work} key={who + language[0]} />
        )}
        <Round icon="more" label={t('Settings')} onPress={() => open('settings')} />
      </View>
      <View style={s.wrap}>
        <ImageBackground
          source={rooms[who]}
          style={{
            height: sceneHeight,
            overflow: 'hidden',
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Android keeps the initial GL buffer size. Scale the whole surface
              when the keyboard opens so the face stays centred and intact. */}
          <View
            collapsable={false}
            style={{
              width: 190,
              height: 190,
              flexShrink: 0,
              transform: [{ scale: (sceneHeight * 1.055) / 190 }],
            }}
          >
            <Mascot model who={who} size={190} motion={motion} beat={messages.length} />
          </View>
          <VoiceMeter who={who} stop={stop} />
        </ImageBackground>
      </View>
      <ScrollView
        ref={log}
        onLayout={() => {
          if (typing) log.current?.scrollToEnd({ animated: false })
        }}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => log.current?.scrollToEnd({ animated: !reduce && !prefs.paused })}
        contentContainerStyle={[s.wrap, { gap: 12, paddingTop: 8, paddingBottom: 18, flexGrow: 1 }]}
      >
        {[opening, ...messages].map((m, i) => {
          const result = actionReply(m.action, t, prefs.lang)
          return (
            <React.Fragment key={i}>
              {(!m.action || m.remote) && (
                <Enter
                  style={{
                    backgroundColor: m.mine ? purple : 'white',
                    borderColor: m.mine ? purple : line,
                    borderWidth: 1,
                    alignSelf: m.mine ? 'flex-end' : 'flex-start',
                    maxWidth: '92%',
                    borderRadius: 23,
                    borderBottomStartRadius: m.mine ? 23 : 6,
                    borderBottomEndRadius: m.mine ? 6 : 23,
                    paddingStart: 16,
                    paddingEnd: m.mine ? 16 : 9,
                    paddingVertical: 11,
                    flexDirection: 'row',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <Txt color={m.mine ? 'white' : ink} style={{ flexShrink: 1, lineHeight: 23 }}>
                    {m.text}
                  </Txt>
                  {m.keepsake && recall.ready && <Bookmark text={m.keepsake} />}
                  {!m.mine && (
                    <Round
                      icon="hear"
                      size={37}
                      label={t('Read aloud')}
                      onPress={() =>
                        m.scene !== undefined
                          ? speak(who, m.scene, m.motion)
                          : m.remote && live
                            ? void speakReply(m.text, m.motion)
                            : say(m.text, m.motion)
                      }
                    />
                  )}
                </Enter>
              )}
              {m.recalled && (
                <Tap style={{ alignSelf: 'flex-start', padding: 5 }} onPress={() => open('memory')}>
                  <Icon n="bookmark" size={15} color={purple} />
                  <Txt color={purple} size={13}>
                    {' '}
                    {t('My memory book')}
                  </Txt>
                </Tap>
              )}
              {m.action && <AgentCard action={m.action} />}
              {!!result && (
                <Enter
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '94%',
                    backgroundColor: 'white',
                    borderColor: line,
                    borderWidth: 1,
                    borderRadius: 22,
                    borderBottomStartRadius: 6,
                    padding: 13,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 9,
                  }}
                >
                  <View style={{ flexShrink: 1, gap: 6 }}>
                    {!!marksIn(result).length && <AppMarks names={marksIn(result)} size={16} />}
                    <Txt
                      testID="action-reply"
                      accessibilityLiveRegion="polite"
                      selectable
                      style={{ lineHeight: 23 }}
                    >
                      {result}
                    </Txt>
                  </View>
                  <Round
                    icon="hear"
                    size={37}
                    label={t('Read aloud')}
                    onPress={() => say(result, m.motion)}
                  />
                </Enter>
              )}
            </React.Fragment>
          )
        })}
        {!messages.length && !waiting && !listening && !planning && <RecentCall />}

        {!waiting && !listening && !messages.at(-1)?.action && <FollowUp />}
        {waiting && (
          <View style={[s.between, { backgroundColor: '#EDE7FF', borderRadius: 20, padding: 12 }]}>
            <Thinking label={t(planning ? 'Plan my day' : 'Let’s think it through together.')} />
            <Round label={t('Stop')} onPress={stopRun} active icon="stop" size={36} />
          </View>
        )}
        {!typing && !capturing && !waiting && !planning && (starters || listening) && (
          <View style={[s.chips, { marginTop: 9 }]}>
            {starters && level >= 5 && !listening && !recall.focus && (
              <Tap
                style={[s.chip, { backgroundColor: purple }]}
                onPress={() => {
                  planMode(true)
                  input.current?.focus()
                }}
              >
                <Icon n="spark" size={17} color="white" />
                <Txt font="Bold" style={{ marginStart: 6 }} size={14} color="white">
                  {t('Plan my day')}
                </Txt>
              </Tap>
            )}
            {starters &&
              [example(0), example(1), t('Just listen')].map((val, i) => (
                <Tap
                  key={i}
                  disabled={waiting}
                  onPress={() => send(val, i === 2 ? undefined : i, i === 2)}
                  style={[s.chip, listening && i === 2 && { backgroundColor: '#D9F7ED' }]}
                >
                  <Txt color={purple} style={{ flexShrink: 1 }} font="Bold" size={14}>
                    {val}
                  </Txt>
                </Tap>
              ))}
            {!listening && <RecallChip />}
            {listening && (
              <Tap style={s.chip} onPress={() => listen(false)}>
                <Txt color={purple} font="Bold" size={14}>
                  {t('Keep chatting')}
                </Txt>
              </Tap>
            )}
          </View>
        )}
      </ScrollView>
      {planning && (
        <View style={[s.wrap, s.between, { paddingTop: 5 }]}>
          <Icon n="plan" color={purple} />
          <Txt size={14} font="Bold" color={purple} style={{ flex: 1 }}>
            {t('Plan my day')} · {live && canPlan ? name : t('Add a task') + ' 1 ; 2 ; 3'}
          </Txt>
          <Round
            label={t('Cancel')}
            icon="close"
            size={33}
            onPress={() => {
              if (waiting) stopRun()
              planMode(false)
            }}
          />
        </View>
      )}
      <View style={[s.wrap, s.between, { paddingVertical: 10, paddingHorizontal: 12, gap: 6 }]}>
        {!capturing && (
          <Round disabled={waiting} label={t('Explore')} icon="plus" active onPress={() => open('tools')} />
        )}
        {level < 2 ? (
          <Txt size={14} color={sub} style={{ flex: 1 }}>
            {t('Choose a reply with your grown-up.')}
          </Txt>
        ) : (
          <>
            {!capturing && (
              <TextInput
                ref={input}
                accessibilityLabel={t('Message')}
                multiline
                maxLength={700}
                style={[
                  s.input,
                  {
                    backgroundColor: 'white',
                    borderRadius: 23,
                    maxHeight: 115,
                    borderColor: line,
                    borderWidth: 1.3,
                  },
                ]}
                value={draft}
                placeholder={
                  planning
                    ? t(live && canPlan ? 'What would help?' : 'Add a task') + '…'
                    : t('Message') + ' ' + name + '…'
                }
                placeholderTextColor={sub}
                onChangeText={write}
                onFocus={() => log.current?.scrollToEnd({ animated: false })}
              />
            )}
            {level >= 5 &&
              regional &&
              !panel &&
              (live ? (
                <VoiceInput disabled={waiting} onBusy={setCapturing} key={language[0] + who} />
              ) : (
                <Round icon="mic" active label={t('Start voice')} onPress={() => open('live')} />
              ))}
            {!capturing && (
              <Tap
                label={t('Send')}
                onPress={() => send(draft)}
                disabled={!draft.trim() || waiting || busy}
                style={[
                  s.tile,
                  { borderRadius: 23, backgroundColor: draft.trim() && !waiting ? purple : sub },
                ]}
              >
                <Icon color="white" n="send" />
              </Tap>
            )}
          </>
        )}
      </View>
    </View>
  )
}
