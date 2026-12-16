import { AppMark } from './AppMarks'
import React, { useEffect, useRef, useState } from 'react'
import { Alert, type Detail } from '../services/dialogs'
import { ActivityIndicator, AppState, Linking, Switch, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { accountFor } from '../services/accounts'
import { apps, blank, type Account } from '../services/connected'
import type { Tool } from '../services/chatTools'
import {
  checkMessages,
  configureMonitor,
  dismissMessage,
  onMessageSignal,
  signals,
  type SignalStatus,
  type Grants,
} from '../services/messageMonitor'
import {
  channels,
  messageDraft,
  type Monitor,
  type Channel,
  type Preference,
  type Target,
  type Suggestion,
} from '../services/importantMessages'
import { Txt, Action, Round, Icon, Tap, purple, sub, styles as s } from '../ui'

type Accounts = Partial<Record<Channel, Account | null>>
export function MessageAlerts({ tool }: { tool?: Tool }) {
  const { t, open, live, inCall, locale, review, resolveTool, say, stop } = useSession()
  const [accounts, list] = useState<Accounts>({})
  const [state, set] = useState<Monitor>()
  const [selected, select] = useState<Grants>({})
  const [preferred, prefer] = useState<Preference>('both')
  const [busy, wait] = useState(true)
  const [issue, report] = useState('')
  const [playing, play] = useState('')
  const [access, showAccess] = useState<SignalStatus>()
  const alive = useRef(false)
  const request = tool?.alertRequest
  const label = t('Important messages')
  const explanation = t(
    'Periodically check Gmail previews and Slack for important messages. Summaries stay on this phone. Each action needs approval.',
  )
  useEffect(() => {
    let current = true
    alive.current = true
    const inspect = () => {
      void signals
        ?.status()
        .then((v) => {
          if (current) showAccess(v)
        })
        .catch(() => {})
    }
    inspect()
    const unsubscribe = onMessageSignal((next) => {
      if (current && live) set(next)
    })
    async function load() {
      const sources: Accounts = { gmail: await accountFor('gmail'), slack: await accountFor('slack') }
      if (!sources.slack?.twoWay) sources.slack = null
      const saved = await checkMessages(live && AppState.currentState === 'active' ? 'auto' : 'cached')
      if (!current) return
      const ids: Grants = {}
      for (const source of channels) {
        const id = sources[source]?.id
        const proposed = request?.channels.includes(source)
        if (id && (proposed ? !request?.disable : saved.rules[source]?.accountId === id)) ids[source] = id
      }
      list(sources)
      select(ids)
      prefer(request && !request.disable ? request.preferred : saved.preferred)
      set(saved)
    }
    void load()
      .catch(() => {
        if (current) report(t('Couldn’t connect. Try again.'))
      })
      .finally(() => {
        if (current) wait(false)
      })
    const refresh = () => {
      if (current && live && AppState.currentState === 'active')
        void checkMessages('auto')
          .then((next) => {
            if (current) set(next)
          })
          .catch(() => {})
    }
    const timer = setInterval(refresh, 60000)
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        inspect()
        refresh()
      }
    })
    return () => {
      current = false
      unsubscribe()
      alive.current = false
      clearInterval(timer)
      sub.remove()
      stop()
    }
  }, [live, request])
  const enabled = channels.filter((k) => selected[k])
  const changed =
    channels.some((k) => selected[k] !== state?.rules[k]?.accountId) ||
    (!!enabled.length && preferred !== state?.preferred)
  const pending = channels
    .flatMap((k) => (state?.rules[k]?.accountId === accounts[k]?.id ? (state?.rules[k]?.items ?? []) : []))
    .sort((a, b) => b.at - a.at)
  function silence() {
    stop()
    play('')
  }
  async function run(fn: () => Promise<Monitor>) {
    if (busy || !alive.current || AppState.currentState !== 'active') return
    silence()
    wait(true)
    report('')
    try {
      const next = await fn()
      if (alive.current) set(next)
    } catch (error) {
      if (error instanceof Error && error.message === 'permission')
        Alert.alert(t('Notifications'), t('Allow notifications in your device settings to get reminders.'), [
          { text: t('Cancel') },
          { text: t('Open settings'), onPress: () => void Linking.openSettings() },
        ])
      else report(t('Couldn’t connect. Try again.'))
    } finally {
      if (alive.current) wait(false)
    }
  }
  const choice = (v: Preference) =>
    v === 'tasks' ? t('Add a task') : v === 'calendar' ? t('Add event') : 'Google Tasks + Google Calendar'
  function confirm() {
    silence()
    const expires = Date.now() + 120000
    const details: Detail[] = channels.map((k) => ({
      icon: k === 'gmail' ? 'papers' : 'chat',
      label: apps[k],
      value: selected[k] ? accounts[k]?.label || '' : t('Off'),
      active: !!selected[k],
    }))
    if (enabled.length)
      details.push({ icon: 'plan', label: t('Review suggestions'), value: choice(preferred), active: true })
    Alert.alert(
      label,
      enabled.length ? explanation : undefined,
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Save'),
          onPress: () =>
            void run(async () => {
              if (Date.now() >= expires) throw Error('stale')
              const saved = await configureMonitor(selected, preferred, label)
              if (tool) resolveTool(tool, 'saved')
              Alert.alert(label, t('Done'))
              return saved
            }),
        },
      ],
      details,
    )
  }
  function propose(item: Suggestion, target: Target) {
    silence()
    const id = accounts[item.source]?.id
    if (!live || !id || state?.rules[item.source]?.accountId !== id) return
    try {
      review({ type: 'tool', key: 'connected', external: messageDraft(item, target, id, Date.now()) })
    } catch {
      report(t('Read again'))
    }
  }
  return (
    <>
      <View style={s.between}>
        <Txt font="Round" color={purple} size={23} style={{ flex: 1 }}>
          {label}
        </Txt>
        {busy ? (
          <ActivityIndicator color={purple} />
        ) : (
          !!state &&
          Object.keys(state.rules).length > 0 && (
            <Round
              icon="refresh"
              label={t('Read again')}
              disabled={!live || changed}
              onPress={() => void run(() => checkMessages('manual'))}
            />
          )
        )}
      </View>
      {!!issue && <Txt color="#9F3155">{issue}</Txt>}
      {live &&
        pending.map((item) => {
          const targets: Target[] =
            state?.preferred === 'both' ? ['tasks', 'calendar'] : [state?.preferred ?? 'tasks']
          const active = playing === item.key
          return (
            <View
              key={item.key}
              style={{ borderRadius: 20, backgroundColor: '#F2EEFF', padding: 15, gap: 9 }}
            >
              <View style={s.between}>
                <AppMark name={item.source} size={16} />
                <Txt size={14} font="Bold" color={purple} style={{ flex: 1 }}>
                  {apps[item.source]} ·{' '}
                  {new Date(item.at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
                </Txt>
                <Round
                  size={36}
                  label={t(active ? 'Stop' : 'Read aloud')}
                  icon={active ? 'stop' : 'hear'}
                  onPress={() => {
                    silence()
                    if (!active) {
                      play(item.key)
                      say(item.summary, 5, () => play(''))
                    }
                  }}
                />
                <Round
                  size={36}
                  disabled={busy}
                  label={t('Dismiss')}
                  icon="close"
                  onPress={() => void run(() => dismissMessage(item.source, item.key))}
                />
              </View>
              <Txt font="Bold" size={17}>
                {item.title}
              </Txt>
              {item.title !== item.summary && <Txt size={15}>{item.summary}</Txt>}
              <View style={s.chips}>
                {targets.map((target) => (
                  <Tap
                    key={target}
                    disabled={busy || changed}
                    onPress={() => propose(item, target)}
                    style={[s.chip, { backgroundColor: 'white' }]}
                  >
                    <AppMark name={target} size={16} />
                    <Txt color={purple} size={14} font="Bold">
                      {choice(target)}
                    </Txt>
                  </Tap>
                ))}
              </View>
            </View>
          )
        })}
      {!busy && state && !!Object.keys(state.rules).length && !pending.length && (
        <Txt color={sub}>{t('No results')}</Txt>
      )}
      <Txt color={sub} size={14}>
        {explanation}
      </Txt>
      {signals && (
        <View style={{ backgroundColor: '#F2EEFF', borderRadius: 20, padding: 16, gap: 10 }}>
          <View style={s.between}>
            <Icon n="bell" color={purple} size={20} />
            <Txt font="Bold" style={{ flex: 1, marginHorizontal: 10 }}>
              {t('Notification access')}
            </Txt>
            {access && (
              <Txt font="Bold" color={access.allowed ? '#136953' : sub}>
                {t(access.allowed ? 'On' : 'Off')}
              </Txt>
            )}
          </View>
          <Txt size={14}>
            {t(
              'When Gmail or Slack posts a notification, Nibloft checks your selected sources immediately. Android grants access to all notifications. Nibloft uses only the app name.',
            )}
          </Txt>
          <Action
            soft
            icon="bell"
            text={t('Open settings')}
            onPress={() => {
              silence()
              void signals?.settings().catch(() => report(t('Couldn’t connect. Try again.')))
            }}
          />
        </View>
      )}
      {channels.map((source) => {
        const a = accounts[source],
          rule = state?.rules[source]
        return (
          <View key={source} style={[s.card, { padding: 15, gap: 10 }]}>
            <AppMark name={source} size={24} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt font="Bold">{apps[source]}</Txt>
              {access && !access[source] && (
                <Tap
                  onPress={() =>
                    void Linking.openURL(
                      'https://play.google.com/store/apps/details?id=' +
                        (source === 'gmail' ? 'com.google.android.gm' : 'com.Slack'),
                    ).catch(() => report(t('Couldn’t connect. Try again.')))
                  }
                >
                  <Txt color={purple} size={14} font="Bold">
                    {apps[source]} · Google Play
                  </Txt>
                </Tap>
              )}
              <Txt size={13} color={sub}>
                {source === 'gmail' ? '★ · ' + t('Important messages') : t('Urgent or time-sensitive')}
              </Txt>
              {a ? (
                <Txt size={13} color={sub}>
                  {a.label}
                </Txt>
              ) : (
                !busy &&
                (inCall ? (
                  <Txt>{t('Connect after the call')}</Txt>
                ) : (
                  <Tap
                    onPress={() =>
                      open('connected', { type: 'tool', key: 'connected', external: blank(source) })
                    }
                  >
                    <Txt color={purple} font="Bold">
                      {t('Connect')}
                    </Txt>
                  </Tap>
                ))
              )}
              {!!rule?.lastSignal && (
                <Txt size={13} color={sub}>
                  {t('Notifications')} · {new Date(rule.lastSignal).toLocaleString(locale)}
                </Txt>
              )}
              {rule?.failed ? (
                <Txt size={13} color="#9F3155">
                  {rule.failureCode === 'membership'
                    ? t('Invite Nibloft to this channel')
                    : rule.failureCode === 'limited'
                      ? t('Read again') + ' (1 min)'
                      : t('Couldn\u2019t connect. Try again.') +
                        (rule.failureCode ? ' \u00b7 ' + rule.failureCode : '')}
                </Txt>
              ) : (
                !!rule?.checked && (
                  <Txt size={13} color={sub}>
                    {t('Read')} · {new Date(rule.checked).toLocaleString(locale)}
                    {rule.limited ? ' …' : ''}
                  </Txt>
                )
              )}
            </View>
            <Switch
              accessibilityLabel={apps[source]}
              value={!!selected[source]}
              disabled={busy || !a || (!live && !selected[source])}
              trackColor={{ true: purple }}
              onValueChange={(v) => select({ ...selected, [source]: v ? a?.id : undefined })}
            />
          </View>
        )
      })}
      {!!enabled.length && (
        <View style={s.chips}>
          {(['tasks', 'calendar', 'both'] as const).map((value) => (
            <Tap
              key={value}
              selected={preferred === value}
              disabled={busy}
              onPress={() => prefer(value)}
              style={[s.chip, { backgroundColor: preferred === value ? purple : '#EFE9FC' }]}
            >
              <Txt size={14} font="Bold" color={preferred === value ? 'white' : purple}>
                {choice(value)}
              </Txt>
            </Tap>
          ))}
        </View>
      )}
      {!live && <Action soft icon="cloud" text={t('Live replies')} onPress={() => open('live')} />}
      <Action
        disabled={busy || !changed || !state || (!live && !!enabled.length)}
        icon="check"
        text={t('Save')}
        onPress={confirm}
      />
      <Action soft disabled={busy} icon="back" text={t('Back')} onPress={() => open('')} />
    </>
  )
}
