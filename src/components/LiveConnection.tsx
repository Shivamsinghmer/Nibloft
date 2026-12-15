import { useEffect, useRef, useState } from 'react'
import * as SecureStore from 'expo-secure-store'
import { View, ActivityIndicator, TextInput, Keyboard } from 'react-native'
import { useSession } from '../hooks/useSession'
import { api, checkProvider, hosted, setAccessCode } from '../services/api'
import { Action, Icon, Txt, sub, purple, tints, styles, line } from '../ui'

const codeKey = 'nibloft.preview.v1'
export function LiveConnection() {
  const { provider, who, t, language, go, connect } = useSession()
  const [state, setState] = useState<'ready' | 'checking' | 'offline' | 'key' | 'access'>('ready')
  const [code, setCode] = useState('')
  const [paired, setPaired] = useState(false)
  useEffect(() => {
    if (!hosted) return
    let active = true
    SecureStore.getItemAsync(codeKey)
      .then((saved) => {
        if (active && saved) {
          setCode(saved)
          setPaired(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const pending = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      pending.current?.abort()
      pending.current = null
    },
    [],
  )
  async function start() {
    if (pending.current) return
    Keyboard.dismiss()
    const job = new AbortController()
    pending.current = job
    setState('checking')
    const timer = setTimeout(() => job.abort(), 20000)
    try {
      const enabled = await checkProvider(provider, job.signal, code.trim())
      if (pending.current !== job) return
      if (!enabled) {
        setState('key')
        return
      }
      if (hosted) {
        await SecureStore.setItemAsync(codeKey, code.trim(), {
          keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        })
        if (pending.current !== job) return
        setAccessCode(code.trim())
      }
      connect(true)
      go('chat')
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
            {provider} · {language[2]}
          </Txt>
        </View>
        <Txt size={14}>
          {provider === 'Sarvam' ? 'Sarvam 105B Conversations' : 'OpenAI'}
          {api === 'http://127.0.0.1:8295' ? '  ·  USB' : ''}
        </Txt>
      </View>
      <Txt color={sub}>
        {t(
          'Live chat is for adults. Your messages and recent conversation will be sent to the AI provider. Do not include personal details.',
        )}
      </Txt>
      {hosted && !paired && (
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
      {state === 'checking' && <ActivityIndicator color={purple} />}
      {(state === 'offline' || state === 'key') && (
        <View style={{ padding: 16, gap: 5, backgroundColor: '#FFF3D8', borderRadius: 17 }}>
          <Txt font="Bold">
            {t(state === 'key' ? 'Check the server key and network.' : 'Couldn’t connect. Try again.')}
          </Txt>
          <Txt size={14}>
            {state === 'key'
              ? provider === 'Sarvam'
                ? 'SARVAM_API_KEY'
                : 'OPENAI_API_KEY'
              : api === 'http://127.0.0.1:8295'
                ? 'USB  ·  npm run phone'
                : provider}
          </Txt>
        </View>
      )}
      <Action
        disabled={state === 'checking' || (hosted && !code.trim())}
        text={t('I’m 18 or older. Enable live chat')}
        onPress={start}
      />
    </>
  )
}
