import { scrolling } from './Motion'
import React, { createContext, useContext, useEffect, useState } from 'react'
import { Alert as NativeAlert, ActivityIndicator, Pressable, Text, View, ScrollView } from 'react-native'
import { StartOver } from './ResetBoundary'
import { AppMark } from './AppMarks'
import { TestCredits } from './TestCredits'
import { student, googleStudent, studentLogin, submitStudentRequest } from '../services/student'
import { studentMarker } from '../services/studentSession'
import { hosted, setAccessCode } from '../services/api'
import { forgetPairing } from '../hooks/useLiveReplies'
import { useSession } from '../hooks/useSession'
import { forgetAccount } from '../services/accounts'
import { resetMonitor } from '../services/messageMonitor'
import { configureChecks } from '../services/dailyChecks'
import { Alert } from '../services/dialogs'
import { Action, Tap, Txt, purple, sub, line, paper, ink } from '../ui'
import { getLanguage } from '../services/language'
import { restore } from '../services/storage'
import resetCopy from '../data/reset-copy.json'

type Account = { owner: string; email?: string }
const Student = createContext({ account: null as Account | null, reload: async () => {} })
export const useStudent = () => useContext(Student)
function message(e: unknown) {
  switch (e instanceof Error ? e.message : '') {
    case 'cancelled':
      return 'Sign-in cancelled. You can try again.'
    case 'different':
      return 'This device belongs to another student. Use the original Google account.'
    case 'restricted':
      return 'This preview is invite-only. Choose your invited Google account.'
    case 'busy':
      return 'Too many attempts. Try again in a minute.'
    case 'expired':
      return 'Sign-in expired. Please try again.'
    default:
      return 'Could not sign in. Check your connection and try again.'
  }
}

// A signed-out install stays locked to its original owner. A different student
// must confirm Start over before this device can be reused.
export function StudentBoundary({ children }: { children: React.ReactNode }) {
  const reset = useContext(StartOver)
  const [account, show] = useState<Account | null>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [language, setLanguage] = useState(1)
  const { t, rtl } = getLanguage(language, 1)
  async function reload() {
    const a = await student.read()
    if (a && !a.email) setLanguage((await restore().catch(() => null))?.prefs.lang || 1)
    show(a ? { owner: a.owner, email: a.email } : null)
  }
  async function run(fn: () => Promise<unknown>) {
    wait(true)
    fail('')
    try {
      await fn()
      await reload()
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void run(async () => {})
  }, [])
  async function erase() {
    const lang = (await restore().catch(() => null))?.prefs.lang || 1
    const { t } = getLanguage(lang, 1)
    NativeAlert.alert(t('Start over'), (resetCopy[lang - 1] ?? resetCopy[0])[1], [
      { text: t('Cancel') },
      { text: t('Erase and restart'), style: 'destructive', onPress: () => reset(lang) },
    ])
  }
  if (account === null || account?.email)
    return <Student.Provider value={{ account, reload }}>{children}</Student.Provider>
  return (
    <ScrollView
      {...scrolling}
      style={{ flex: 1, backgroundColor: paper, direction: rtl ? 'rtl' : 'ltr' }}
      contentContainerStyle={{
        flexGrow: 1,
        padding: 30,
        paddingVertical: 60,
        justifyContent: 'center',
        gap: 18,
      }}
    >
      {busy ? (
        <ActivityIndicator color={purple} />
      ) : (
        <>
          <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: ink }}>
            {t('Your Nibloft space')}
          </Text>
          <Text style={{ fontSize: 16, color: sub }}>
            {t('Sign in with the same Google account to reopen your private space on this phone.')}
          </Text>
          {!!error && (
            <Text accessibilityRole="alert" style={{ color: '#932244' }}>
              {t(error)}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => void run(account ? googleStudent : async () => {})}
            style={{
              padding: 16,
              borderWidth: 1,
              borderColor: line,
              backgroundColor: 'white',
              borderRadius: 24,
              alignItems: 'center',
              flexDirection: 'row',
              gap: 14,
            }}
          >
            <AppMark name="google" />
            <Text style={{ fontWeight: '600', color: ink, flexShrink: 1 }}>
              {t(account ? 'Continue with Google' : 'Try again')}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => void erase()}>
            <Text style={{ color: purple, paddingVertical: 10 }}>{t('Start over')}</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  )
}

export function StudentAccount({
  disabled = false,
  compact = false,
}: {
  disabled?: boolean
  compact?: boolean
}) {
  const { account, reload } = useStudent()
  const { disableLive, clearChat, t, inCall, stop, restricted, level, open, who } = useSession()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  if (!hosted || inCall || (!account && (!studentLogin || restricted || level < 5))) return null
  const blocked = disabled || busy
  async function change() {
    if (blocked) return
    wait(true)
    fail('')
    try {
      stop()
      if (account) {
        await disableLive()
        await forgetPairing()
        await student.close()
      } else {
        await googleStudent()
        setAccessCode('')
        // The original preview handles have a different server binding.
        // Re-consent before any student can use those connections.
        await disableLive()
        await forgetPairing()
        await resetMonitor()
        await configureChecks()
        await forgetAccount('gmail')
        await forgetAccount('slack')
      }
      setAccessCode('')
      clearChat()
      await reload()
      if (!account && !compact) open('live')
    } catch (e) {
      await reload().catch(() => {})
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  const title = t(account ? 'Sign out' : 'Continue with Google')
  function confirm() {
    Alert.alert(
      title,
      account
        ? 'This locks your space and pauses live features. Sign back in with the same account to return. Existing reminders and Clock alarms may still appear.'
        : 'For invited adults. Google shares your email and profile with Nibloft for sign-in. This keeps this phone’s local data with your account and clears the current chat. Existing preview integrations will need to be reconnected. Your memory book keeps its separate key.',
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: account ? title : 'I’m 18 or older. Continue', onPress: () => void change() },
      ],
    )
  }
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 22,
        backgroundColor: 'white',
        borderColor: line,
        borderWidth: 1,
        gap: 10,
      }}
    >
      <Txt size={14} color={sub}>
        {account ? 'Signed in to Nibloft' : 'Student account · Private preview'}
      </Txt>
      {account ? (
        <>
          <Txt font="Bold" size={16} testID="student-signed-in">
            {account.email}
          </Txt>
          {!compact && (
            <TestCredits
              key={account.owner}
              owner={account.owner}
              eligible={!restricted && level >= 5}
              who={who}
            />
          )}
          {!compact && <Action soft disabled={blocked} text={title} onPress={confirm} />}
          {!compact && <StudentRequest disabled={blocked} />}
        </>
      ) : (
        <>
          <Tap
            id="student-google"
            disabled={blocked}
            onPress={confirm}
            style={{
              flexDirection: 'row',
              borderWidth: 1,
              borderColor: line,
              borderRadius: 24,
              padding: 13,
              gap: 12,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <AppMark name="google" />
            <Txt font="Bold" size={16} style={{ flexShrink: 1 }}>
              {title}
            </Txt>
          </Tap>
          <Txt size={13} color={sub}>
            No inbox or file permissions. You can keep using local features without signing in.
          </Txt>
        </>
      )}
      {busy && <ActivityIndicator color={purple} />}
      {!!error && (
        <Txt accessibilityRole="alert" color="#932244">
          {t(error)}
        </Txt>
      )}
    </View>
  )
}

export function StudentRequest({
  reply,
  disabled = false,
  voice = false,
}: {
  reply?: string
  disabled?: boolean
  voice?: boolean
}) {
  const { account } = useStudent()
  const { t } = useSession()
  const [state, set] = useState<'ready' | 'busy' | 'sent' | 'error' | 'limited'>('ready')
  const reporting = reply !== undefined
  if (!account || (reporting && !reply.trim())) return null
  const title = voice ? 'Report last voice reply' : reporting ? 'Report reply' : 'Request account deletion'
  const excerpt = reporting ? Array.from(reply).slice(0, 2000).join('') : undefined
  async function send(owner: string) {
    set('busy')
    try {
      await submitStudentRequest(owner, excerpt)
      set('sent')
    } catch (e) {
      set(e instanceof Error && e.message === 'busy' ? 'limited' : 'error')
    }
  }
  function review() {
    if (!account) return
    Alert.alert(
      title,
      reporting
        ? 'Share this excerpt and your account ID with the review team? Check it for private details before sending.\n\n' +
            excerpt
        : 'Ask the team to delete your student account and its reports? This request requires manual review. You’ll stay signed in until it’s processed. Your local data, separate memory book and files in connected apps will remain.',
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: reporting ? 'Send report' : 'Request deletion',
          style: reporting ? 'default' : 'destructive',
          onPress: () => void send(account.owner),
        },
      ],
    )
  }
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
      {state === 'sent' ? (
        <Txt color={sub} size={14}>
          {reporting
            ? 'Report received. Thank you.'
            : 'Request received. Account deletion is pending review.'}
        </Txt>
      ) : (
        <Tap
          disabled={disabled || state === 'busy'}
          onPress={review}
          style={{ paddingHorizontal: 6, minHeight: 44, justifyContent: 'center' }}
        >
          <Txt color={reporting ? sub : '#932244'} size={14}>
            {state === 'busy' ? 'Sending…' : title}
          </Txt>
        </Tap>
      )}
      {state === 'error' && (
        <Txt color="#932244" size={14}>
          Couldn’t confirm receipt. Check your connection and sign-in, then try again.
        </Txt>
      )}
      {state === 'limited' && (
        <Txt color={sub} size={14}>
          Request limit reached. Please try later.
        </Txt>
      )}
    </View>
  )
}

export function liveMarker(account: Account | null) {
  return account ? studentMarker(account.owner) : ''
}
