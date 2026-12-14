import { useEffect, useRef, useState } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { useSession } from '../hooks/useSession'
import { api, checkProvider } from '../services/api'
import { Action, Icon, Txt, sub, purple, tints } from '../ui'

export function LiveConnection() {
  const { provider, who, t, language, go, clearChat, connect } = useSession()
  const [state, setState] = useState<'ready' | 'checking' | 'offline' | 'key'>('ready')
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
    const job = new AbortController()
    pending.current = job
    setState('checking')
    const timer = setTimeout(() => job.abort(), 6000)
    try {
      const enabled = await checkProvider(provider, job.signal)
      if (pending.current !== job) return
      if (!enabled) {
        setState('key')
        return
      }
      clearChat()
      connect(true)
      go('chat')
    } catch {
      if (pending.current === job) setState('offline')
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
      <Action disabled={state === 'checking'} text={t('I’m 18 or older. Enable live chat')} onPress={start} />
    </>
  )
}
