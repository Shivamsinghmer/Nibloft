import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { Round, styles, useTheme } from '../ui'
import { Thinking } from './WorkActivity'
import { RecoveryNotice } from './RecoveryNotice'

export function WaitingTurn({ planning, stop }: { planning: boolean; stop: () => void }) {
  const { t } = useTheme()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6500)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.between, { backgroundColor: '#EDE7FF', borderRadius: 20, padding: 10 }]}
    >
      <Thinking
        label={t(slow ? 'Still working…' : planning ? 'Plan my day' : 'Let’s think it through together.')}
      />
      <Round label={t('Stop')} onPress={stop} active icon="stop" size={44} />
    </View>
  )
}

export function ChatRecovery({ focus, disabled }: { focus: () => void; disabled: boolean }) {
  const {
    missedTurn,
    draft,
    live,
    connecting,
    reconnecting,
    retryLive,
    editMissed,
    dismissTurn,
    send,
    open,
    t,
    callExit,
    setCallExit,
    lang,
  } = useSession()
  const which = lang === 2 ? 1 : lang === 3 ? 2 : 0
  const same = missedTurn && draft.trim() === missedTurn.text.trim()
  const reason = missedTurn?.reason
  const edit = !same || reason === 'edit' || reason === 'draft'
  return (
    <>
      {(reason === 'credits' || callExit === 'credits') && (
        <RecoveryNotice
          id="credit-limit"
          symbol="bolt"
          quiet
          title={t(callExit === 'credits' ? 'Voice allowance used' : 'Chat credits used')}
          detail={
            callExit === 'credits'
              ? t('You can still type. Check your plan for voice time.')
              : t('Free resets monthly. Pro resets daily. Local features stay free.')
          }
          close={{
            label: t('Close'),
            press: () => {
              if (reason === 'credits') dismissTurn()
              setCallExit(undefined)
            },
          }}
          action={{ label: t('View plan'), icon: 'spark', disabled, press: () => open('settings') }}
        />
      )}
      {callExit && callExit !== 'credits' && (
        <RecoveryNotice
          id="call-recovery"
          symbol="micOff"
          quiet={callExit !== 'failed'}
          title={
            callExit === 'failed'
              ? t('Voice unavailable')
              : callExit === 'background'
                ? [
                    'Call ended in the background',
                    'ऐप बंद होने पर कॉल खत्म हुई',
                    'Background mein call band ho gayi',
                  ][which]
                : ['Three-minute call complete', 'तीन मिनट की कॉल पूरी हुई', 'Teen minute ki call poori hui'][
                    which
                  ]
          }
          detail={
            [
              'Your mic is off. Start another call or keep typing here.',
              'माइक बंद है। फिर कॉल करें या यहाँ लिखें।',
              'Mic band hai. Phir call karein ya yahan likhein.',
            ][which]
          }
          close={{ label: t('Close'), press: () => setCallExit(undefined) }}
          action={{
            label: live ? ['New call', 'नई कॉल', 'Nayi call'][which] : t('Live replies'),
            icon: 'audio',
            disabled,
            press: () => open(live ? 'callStart' : 'live'),
          }}
        />
      )}
      {missedTurn && reason !== 'credits' && (
        <RecoveryNotice
          id="chat-recovery"
          symbol={
            reason === 'timeout'
              ? 'clock'
              : reason === 'stopped'
                ? 'stop'
                : reason === 'draft'
                  ? 'chat'
                  : 'cloud'
          }
          quiet={reason === 'stopped' || reason === 'draft'}
          title={t(
            reason === 'draft'
              ? 'Your message'
              : reason === 'stopped'
                ? 'Stopped'
                : reason === 'timeout'
                  ? 'Response timed out'
                  : reason === 'access' && !live
                    ? 'Live replies'
                    : 'No reply yet',
          )}
          detail={
            !same
              ? missedTurn.text
              : t('Your text is still here.') +
                (!edit && !live
                  ? ' ' + t(connecting ? 'Connecting' : 'Offline replies') + (connecting ? '…' : '')
                  : '')
          }
          close={{ label: t('Close'), press: dismissTurn }}
          action={
            edit
              ? {
                  label: t('Edit'),
                  icon: 'chat',
                  disabled,
                  press: () => {
                    editMissed()
                    focus()
                  },
                }
              : live
                ? { label: t('Try again'), icon: 'refresh', disabled, press: () => void send(draft) }
                : {
                    label: t(connecting ? 'Connecting' : reconnecting ? 'Try again' : 'Live replies'),
                    icon: 'cloud',
                    disabled: disabled || connecting,
                    press: () => (reconnecting ? retryLive() : open('live')),
                  }
          }
        />
      )}
    </>
  )
}
