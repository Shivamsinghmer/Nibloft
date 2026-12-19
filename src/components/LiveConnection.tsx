import { useEffect, useRef, useState } from 'react'
import { savedPreviewCode } from '../hooks/useLiveReplies'
import { studentLogin, studentOnly } from '../services/student'
import { StudentAccount, liveMarker, useStudent } from './StudentAccount'
import { View, ActivityIndicator, TextInput, Keyboard } from 'react-native'
import { useSession } from '../hooks/useSession'
import { checkProvider, hosted } from '../services/api'
import { Action, Icon, Txt, sub, purple, tints, styles, line } from '../ui'

export function LiveConnection({ setup = false }: { setup?: boolean }) {
  const { provider, who, t, language, go, enableLive, live, connecting } = useSession()
  const [state, setState] = useState<'ready' | 'checking' | 'offline' | 'access'>('ready')
  const [code, setCode] = useState('')
  const [paired, setPaired] = useState(false)
  const { account } = useStudent()
  const marker = liveMarker(account)
  const [manual, showManual] = useState(!studentLogin)
  const credential = marker || (studentOnly ? '' : code.trim())
  useEffect(() => {
    if (!hosted || marker || studentOnly) return
    let active = true
    savedPreviewCode()
      .then((saved) => {
        if (active && saved && !saved.startsWith('student:')) {
          setCode(saved)
          setPaired(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [marker])
  const pending = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      pending.current?.abort()
      pending.current = null
    },
    [],
  )
  useEffect(() => {
    if (live && !setup) go('chat')
  }, [live])
  async function start() {
    if (pending.current) return
    Keyboard.dismiss()
    const job = new AbortController()
    pending.current = job
    setState('checking')
    const timer = setTimeout(() => job.abort(), 20000)
    try {
      const enabled = await checkProvider(provider, job.signal, credential)
      if (pending.current !== job) return
      if (!enabled) {
        setState('offline')
        return
      }
      await enableLive(credential)
    } catch (e) {
      if (pending.current === job) {
        if (e instanceof Error && e.message === 'access') {
          setState('access')
          setPaired(false)
          setCode('')
        } else setState('offline')
      }
    } finally {
      clearTimeout(timer)
      if (pending.current === job) pending.current = null
    }
  }
  return (
    <>
      <View style={{ backgroundColor: tints[who], borderRadius: 20, padding: 17, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon n="cloud" color={purple} />
          <Txt font="Bold">
            {t('Live replies')} · {language[2]}
          </Txt>
        </View>
      </View>
      <Txt color={sub}>
        {t(
          'Live chat is for adults. Your messages and recent conversation will be sent to the AI provider. Do not include personal details.',
        )}
      </Txt>
      <StudentAccount compact disabled={state === 'checking'} />
      {hosted && !studentOnly && !marker && !paired && !manual && (
        <Action soft text="Use a preview code" onPress={() => showManual(true)} />
      )}
      {hosted && !studentOnly && !marker && manual && !paired && (
        <View style={{ gap: 6 }}>
          <Txt font="Bold">
            {t('Live replies')} · {language[0] === 'hi-IN' ? 'एक्सेस कोड' : 'Access code'}
          </Txt>
          <TextInput
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            maxLength={128}
            accessibilityLabel={t('Live replies') + ' · Access code'}
            style={[
              styles.input,
              {
                flex: 0,
                backgroundColor: 'white',
                borderRadius: 18,
                borderColor: state === 'access' ? '#AC3651' : line,
                borderWidth: 1.3,
              },
            ]}
            value={code}
            onChangeText={setCode}
            editable={state !== 'checking'}
          />
          {state === 'access' && <Txt color="#AC3651">{t('Couldn’t connect. Try again.')}</Txt>}
        </View>
      )}
      {marker && state === 'access' && (
        <Txt color="#AC3651">
          Access expired. Sign out in Settings and reconnect with your invited account.
        </Txt>
      )}
      {state === 'checking' && <ActivityIndicator color={purple} />}
      {state === 'offline' && (
        <View style={{ padding: 16, gap: 5, backgroundColor: '#FFF3D8', borderRadius: 17 }}>
          <Txt font="Bold">{t('Couldn’t connect. Try again.')}</Txt>
        </View>
      )}
      <Action
        disabled={connecting || state === 'checking' || (hosted && !credential)}
        text={t('I’m 18 or older. Enable live chat')}
        onPress={start}
      />
    </>
  )
}
