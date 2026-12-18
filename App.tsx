import { ResetBoundary } from './src/components/ResetBoundary'
import { StudentBoundary } from './src/components/StudentAccount'
import { callWords } from './src/components/CallNotes'
import { CallRoom, CallPrivacy } from './src/components/VoiceCall'
import { useFonts } from 'expo-font'
import { StatusBar } from 'expo-status-bar'
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { preventScreenCaptureAsync, allowScreenCaptureAsync } from 'expo-screen-capture'
import { Alert, currentDialog, decideDialog, subscribeDialogs } from './src/services/dialogs'
import { CompanionDialog } from './src/components/CompanionDialog'
import { Image, KeyboardAvoidingView, Modal, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Dock } from './src/components/Navigation'
import { Enter, Sheet, Theme, paper } from './src/ui'

import { SessionContext, useSessionState } from './src/hooks/useSession'
import { Router } from './src/screens/Router'
import { Settings } from './src/screens/Settings'
const titles: Record<string, string> = {
  tools: 'Explore',
  connected: 'Connected apps',
  review: 'Add to My day',
  request: 'Your companion',
  day: 'My day',
  storage: 'Save to cloud',
  pairs: 'Play',
  compose: 'Set a reminder',
  study: 'Study',
  play: 'Play',
  game: 'Play',
  settings: 'Settings',
  buddy: 'Change companion',
  language: 'Your language',
  stage: 'Choose your stage',
  moods: 'How are you feeling?',
  reminder: 'Remind me',
  live: 'Live replies',
  memory: 'My memory book',
}
const main = ['home', 'chat', 'day', 'play', 'study']
const brand = require('./assets/mark.png')
export default function App() {
  return (
    <SafeAreaProvider>
      <ResetBoundary>
        <StudentBoundary>
          <Mobile />
        </StudentBoundary>
      </ResetBoundary>
    </SafeAreaProvider>
  )
}
// Android copies FLAG_SECURE from the Activity when the dialog is created.
// Mount a separate dialog only after the OS has applied capture protection.
let capture = Promise.resolve()
function ProtectedSheet(props: React.ComponentProps<typeof Sheet>) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    const tag = 'nibloft-private'
    capture = capture
      .then(() => preventScreenCaptureAsync(tag))
      .then(() => {
        if (active) setReady(true)
      })
      .catch(() => {
        if (active) {
          props.onClose()
          Alert.alert('Nibloft', 'Screen protection unavailable. Please try again.')
        }
      })
    return () => {
      active = false
      capture = capture.then(() => allowScreenCaptureAsync(tag)).catch(() => {})
    }
  }, [])
  return ready ? <Sheet {...props} /> : null
}
function Mobile() {
  const [fonts, err] = useFonts({
    Round: require('@expo-google-fonts/fredoka/600SemiBold/Fredoka_600SemiBold.ttf'),
    Body: require('@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf'),
    Bold: require('@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf'),
  })
  const session = useSessionState()
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog)
  const Panel = [
    'memory',
    'storage',
    'live',
    'callNote',
    'callStart',
    'connected',
    'brief',
    'routine',
  ].includes(session.panel)
    ? ProtectedSheet
    : Sheet
  const { prefs, loaded, screen, panel, reduce, typing, open, go, t, rtl } = session
  if (!loaded || (!fonts && !err))
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: paper }}>
        <Image source={brand} style={{ width: 92, height: 92 }} resizeMode="contain" />
      </View>
    )
  const dark = prefs.ready && !session.inCall && !['home', 'game', 'pairs'].includes(screen)
  const popup = dialog ? <CompanionDialog key={dialog.id} dialog={dialog} who={session.who} /> : null
  const cancelPopup = () => {
    if (dialog) decideDialog(dialog)
  }
  return (
    <SessionContext.Provider value={session}>
      <Theme.Provider value={{ t, rtl, still: prefs.paused || reduce, mature: prefs.level >= 3 }}>
        <StatusBar style={dark ? 'dark' : 'light'} />
        <KeyboardAvoidingView
          enabled={typing}
          style={{ flex: 1, backgroundColor: paper, direction: rtl ? 'rtl' : 'ltr' }}
          behavior="padding"
        >
          <Enter fade={main.includes(screen)} key={screen + '-' + prefs.ready} style={{ flex: 1 }}>
            {session.inCall ? <CallRoom /> : <Router />}
          </Enter>
          {!session.inCall &&
            prefs.ready &&
            !(screen === 'home' && prefs.setup) &&
            main.includes(screen) &&
            !typing && <Dock current={screen} go={go} />}
          <Panel
            visible={!!panel}
            onBack={
              session.settingsBack && !dialog && !session.busy && !session.briefing.saving
                ? () => open(session.settingsBack!)
                : undefined
            }
            overlay={popup}
            title={
              panel === 'preferences'
                ? t('Preferences')
                : panel === 'privacy'
                  ? t(session.level >= 5 && !session.restricted ? 'Memory & privacy' : 'Chat')
                  : panel === 'storage'
                    ? session.recall.storage.labels[0]
                    : panel === 'callStart'
                      ? session.name + ' · ' + callWords(session.lang).call
                      : panel === 'callNote'
                        ? callWords(session.lang).title
                        : panel === 'brief'
                          ? t('Your day')
                          : panel === 'routine'
                            ? session.briefing.labels[0]
                            : t(titles[panel] || '')
            }
            onClose={() => {
              if (dialog) return cancelPopup()
              if (!session.busy && !session.briefing.saving) open('')
            }}
            page={panel}
            notice={session.inCall ? <CallPrivacy /> : undefined}
          >
            <Settings />
          </Panel>
        </KeyboardAvoidingView>
        {!panel && popup && (
          <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={cancelPopup}>
            {popup}
          </Modal>
        )}
      </Theme.Provider>
    </SessionContext.Provider>
  )
}
