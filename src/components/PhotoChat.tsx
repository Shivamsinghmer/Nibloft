import React, { useState } from 'react'
import { NativeModules, Image, View, Platform } from 'react-native'

import { billingSandbox } from '../services/buildChannel'
import { useSession } from '../hooks/useSession'
import { Tap, Txt, Icon, Round, Enter, purple, sub, rooms } from '../ui'
export function PhotoTools() {
  const {
    pro,
    t,
    level,
    live,
    open,
    restricted,
    screen,
    waiting,
    attachPhoto,
    photoNotice,
    planMode,
    listen,
  } = useSession()
  const [error, fail] = useState('')
  const [busy, picking] = useState(false)
  if (screen !== 'chat' || level < 5 || restricted || Platform.OS !== 'android') return null
  async function pick(sample: boolean) {
    if (!pro) {
      open('settings')
      return
    }
    if (!live) {
      open('live')
      return
    }
    if (busy || waiting) return
    picking(true)
    fail('')
    try {
      let image: string | null
      if (sample && billingSandbox) {
        image = await NativeModules.NibloftChatPhoto.sample()
      } else image = await NativeModules.NibloftChatPhoto.pick()
      if (!image) return
      if (image.length > 700000) throw Error()
      attachPhoto(image)
      photoNotice('')
      planMode(false)
      listen(false)
      open('')
    } catch (e) {
      const code = (e as { code?: string }).code
      fail(
        sample
          ? 'Sample unavailable · ' + (code || 'app')
          : code === 'IMAGE'
            ? 'Try a smaller photo or screenshot.'
            : 'Photo picker unavailable. Try again.',
      )
    } finally {
      picking(false)
    }
  }
  return (
    <View style={{ backgroundColor: '#F3EEFF', borderRadius: 22, padding: 15, gap: 9 }}>
      <Tap
        id="choose-chat-photo"
        disabled={busy || waiting}
        onPress={() => void pick(false)}
        style={{ gap: 12 }}
      >
        <View style={{ borderRadius: 16, overflow: 'hidden' }}>
          <Image source={rooms[4]} resizeMethod="resize" style={{ width: 51, height: 54 }} />
        </View>
        <View style={{ flex: 1, gap: 3, marginStart: 12, marginEnd: 6 }}>
          <Txt font="Bold">
            {t('Add a photo')}{' '}
            <Txt font="Bold" color={purple} size={11}>
              PRO
            </Txt>
          </Txt>
          <Txt size={13} color={sub}>
            {t('Ask about a picture or screenshot.')}
          </Txt>
        </View>
        <Icon n="next" color={purple} />
      </Tap>
      {!!error && <Txt size={13}>{t(error)}</Txt>}
      {billingSandbox && pro && (
        <Tap
          id="sample-photo"
          disabled={busy || waiting}
          onPress={() => void pick(true)}
          style={{ minHeight: 44, justifyContent: 'center', backgroundColor: 'white', borderRadius: 14 }}
        >
          <Txt color={purple} font="Bold" size={14}>
            Try a sample photo
          </Txt>
        </Tap>
      )}
    </View>
  )
}
export function PhotoPreview() {
  const { photo, attachPhoto, t, photoError, waiting, pro, live, write, draft, typing } = useSession()
  if (!photo) return null
  return (
    <>
      {!waiting && !draft && !typing && (
        <View
          style={{
            flexDirection: 'row',
            gap: 7,
            paddingHorizontal: 14,
            paddingVertical: 7,
            flexWrap: 'wrap',
          }}
        >
          {[
            ['Explain', 'Explain the main idea in this photo.'],
            ['Read text', 'Read the visible text in this photo.'],
            ['Quiz me', 'Make a short quiz about this picture.'],
          ].map(([label, prompt]) => (
            <Tap
              key={label}
              onPress={() => write(t(prompt))}
              style={{
                minHeight: 42,
                borderRadius: 17,
                paddingHorizontal: 13,
                borderWidth: 1,
                borderColor: '#DCD2FD',
                backgroundColor: 'white',
              }}
            >
              <Txt size={13} color={purple} font="Bold">
                {t(label)}
              </Txt>
            </Tap>
          ))}
        </View>
      )}
      <Enter
        kind="rise"
        style={{
          marginHorizontal: 14,
          borderRadius: 18,
          padding: 10,
          backgroundColor: '#F0ECFF',
          alignItems: 'center',
          flexDirection: 'row',
          gap: 10,
        }}
      >
        <Image
          source={{ uri: 'data:image/jpeg;base64,' + photo }}
          style={{ width: 68, height: 78, borderRadius: 13 }}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <Txt size={14} font="Bold">
            {t(
              waiting
                ? 'Looking at your photo…'
                : !pro
                  ? 'Pro required'
                  : !live
                    ? 'Live replies required'
                    : 'Photo attached',
            )}
          </Txt>
          <Txt color={sub} size={12}>
            {t(photoError || 'Send shares this photo with the AI. Avoid private details.')}
          </Txt>
        </View>
        <Round disabled={waiting} icon="close" label={t('Remove photo')} onPress={() => attachPhoto('')} />
      </Enter>
    </>
  )
}
