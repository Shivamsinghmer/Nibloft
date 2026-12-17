import React, { createContext, useEffect, useState } from 'react'
import { View, ActivityIndicator, Image, Text, Pressable } from 'react-native'
import { pendingReset, resetDevice } from '../services/deviceReset'
import { getLanguage } from '../services/language'
import { purple, ink, paper } from '../ui'

export const StartOver = createContext<(lang: number) => void>(() => {})

// Unmount the entire old session before draining its saves. Even a force-close
// mid-reset must never restore a half-erased profile or its background jobs.
export function ResetBoundary({ children }: { children: React.ReactNode }) {
  const [lang, begin] = useState<number>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (lang === 0) return
    let active = true
    async function run() {
      if (lang === undefined) {
        const pending = await pendingReset()
        if (active) begin(pending)
        return
      }
      await resetDevice(lang)
      if (active) begin(0)
    }
    run().catch(() => {
      if (active) fail(true)
    })
    return () => {
      active = false
    }
  }, [lang, attempt])
  if (lang === 0) return <StartOver.Provider value={begin}>{children}</StartOver.Provider>
  const { t } = getLanguage(lang || 1, 1)
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: paper,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
        gap: 18,
      }}
    >
      <Image
        source={require('../../assets/mark.png')}
        style={{ width: 84, height: 84 }}
        resizeMode="contain"
      />
      {failed ? (
        <>
          <Text accessibilityRole="alert" style={{ fontSize: 17, textAlign: 'center', color: ink }}>
            {lang ? t('Start over') + ' · ' : ''}
            {t('Could not save changes.')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              fail(false)
              retry((n) => n + 1)
            }}
            style={{ backgroundColor: purple, padding: 16, borderRadius: 16 }}
          >
            <Text style={{ color: 'white', fontSize: 16 }}>{t('Try again')}</Text>
          </Pressable>
        </>
      ) : (
        !!lang && (
          <>
            <ActivityIndicator color={purple} />
            <Text accessibilityLiveRegion="polite" style={{ color: ink, fontSize: 17 }}>
              {t('Still working…')}
            </Text>
          </>
        )
      )}
    </View>
  )
}
