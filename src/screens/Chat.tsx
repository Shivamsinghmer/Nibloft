import { VoiceInput } from '../components/VoiceInput'
import { VoiceCall } from '../components/VoiceCall'
import React, { useRef, useState } from 'react'
import { ActivityIndicator, ImageBackground, ScrollView, TextInput, View } from 'react-native'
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
    provider,
    panel,
    messages,
    draft,
    write,
    listening,
    listen,
    live,
    waiting,
    send,
  } = useSession()
  const [capturing, setCapturing] = useState(false)
  const log = useRef<ScrollView>(null)
  const pad = useSafeAreaInsets()

  const motion = waiting || listening ? 2 : (messages.at(-1)?.motion ?? 0)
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
              {live ? provider : t('Offline replies')} · {language[1]}
            </Txt>
          </View>
        </Tap>
        {level >= 5 &&
          provider === 'Sarvam' &&
          !panel &&
          ['en-IN', 'hi-IN', 'hinglish', 'auto'].includes(language[0]) && (
            <VoiceCall disabled={waiting || capturing} key={who + language[0]} />
          )}
        <Round icon="more" label={t('Settings')} onPress={() => open('settings')} />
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
        {!typing && messages.length <= 2 && (
          <ImageBackground
            source={rooms[who]}
            style={{
              height: messages.length ? 138 : 175,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: 26,
              overflow: 'hidden',
            }}
          >
            <Mascot
              model
              who={who}
              size={messages.length ? 149 : 185}
              motion={messages.length ? motion : 1}
              beat={messages.length}
            />
          </ImageBackground>
        )}
        {[opening, ...messages].map((m, i) => (
          <Enter
            key={i}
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
            {!m.mine && (
              <Round
                icon="hear"
                size={37}
                label={t('Read aloud')}
                onPress={() =>
                  m.scene !== undefined
                    ? speak(who, m.scene)
                    : m.remote && live
                      ? void speakReply(m.text)
                      : say(m.text)
                }
              />
            )}
          </Enter>
        ))}
        {waiting && <ActivityIndicator color={purple} />}
        {!typing && !capturing && (
          <View style={[s.chips, { marginTop: 9 }]}>
            {[example(0), example(1), t('Just listen')].map((val, i) => (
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
      <View style={[s.wrap, s.between, { paddingVertical: 10, paddingHorizontal: 12, gap: 6 }]}>
        {!capturing && !typing && (
          <Round disabled={waiting} label={t('Pick a mood')} icon="smile" onPress={() => open('moods')} />
        )}
        {level < 2 ? (
          <Txt size={14} color={sub} style={{ flex: 1 }}>
            {t('Choose a reply with your grown-up.')}
          </Txt>
        ) : (
          <>
            {!capturing && (
              <TextInput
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
                placeholder={t('Message') + ' ' + name + '…'}
                placeholderTextColor={sub}
                onChangeText={write}
                onFocus={() => log.current?.scrollToEnd({ animated: false })}
              />
            )}
            {level >= 5 &&
              provider === 'Sarvam' &&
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
                disabled={!draft.trim() || waiting}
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
