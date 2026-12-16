import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, AppState, TextInput, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { Action, Icon, Row, Tap, Txt, inks, tints, purple, sub, styles as s } from '../ui'
import { accountFor, connect, forgetAccount, sendApproved } from '../services/accounts'
import { apps, blank, matches, payload, type Account, type AppKey, type Draft } from '../services/connected'
import { localTime } from '../services/actions'
import type { Tool } from '../services/chatTools'

const keys = Object.keys(apps) as AppKey[]
const icons = { calendar: 'plan', tasks: 'list', slack: 'chat' }
const tones = { calendar: 2, tasks: 1, slack: 0 }
function describe(d: Draft, t: (key: string) => string) {
  return d.app === 'slack' ? t('Send') : d.app === 'tasks' ? t('Add a task') : t('Add event')
}
function display(d: Draft) {
  const body = payload(d, Date.now())
  if (!body || !('start' in body) || !body.start) return d.day
  return (
    d.day +
    ' · ' +
    d.clock +
    ' → ' +
    localTime(new Date(body.end.dateTime))
      .replace(d.day + 'T', '')
      .replace('T', ' ') +
    ' · ' +
    Intl.DateTimeFormat().resolvedOptions().timeZone
  )
}

export function ConnectedApps({ tool }: { tool?: Tool }) {
  const { t, open, resolveTool, live, inCall } = useSession()
  const [draft, set] = useState<Draft | undefined>(tool?.external)
  const [accounts, list] = useState<Partial<Record<AppKey, Account | null>>>({})
  const [busy, wait] = useState(true)
  const [issue, report] = useState('')
  const job = useRef(false)
  const life = useRef(new AbortController())
  const app = draft?.app
  const account = app ? accounts[app] : null
  useEffect(() => {
    const controller = new AbortController()
    life.current = controller
    void Promise.all(keys.map(async (key) => [key, await accountFor(key)] as const))
      .then((rows) => {
        if (!controller.signal.aborted) list(Object.fromEntries(rows))
      })
      .catch(() => report(t('Couldn’t connect. Try again.')))
      .finally(() => wait(false))
    return () => controller.abort()
  }, [])
  function finish(status: 'dismissed' | 'saved' | 'unknown') {
    if (tool?.external) resolveTool(tool, status)
    if (!life.current.signal.aborted) open('')
  }
  async function run(fn: () => Promise<void>) {
    if (job.current || life.current.signal.aborted || AppState.currentState !== 'active') return
    job.current = true
    wait(true)
    report('')
    try {
      await fn()
    } catch (error) {
      report(
        t(
          error instanceof Error && error.message === 'unconfigured'
            ? 'Setup pending'
            : 'Couldn’t connect. Try again.',
        ),
      )
    } finally {
      job.current = false
      wait(false)
    }
  }
  function manage(key: AppKey) {
    if (accounts[key]) {
      Alert.alert(apps[key], accounts[key]!.label, [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove from device'),
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              await forgetAccount(key)
              list((old) => ({ ...old, [key]: null }))
            }),
        },
      ])
      return
    }
    if (!live) return open('live')
    void run(async () => {
      const next = await connect(key, life.current.signal)
      if (next) list((old) => ({ ...old, [key]: next }))
    })
  }
  function approve(d: Draft, a: Account) {
    if (job.current || !matches(d, a) || !payload(d, Date.now())) return
    const snapshot = { ...d, text: d.text.trim() }
    const summary = [a.label, display(snapshot), snapshot.text].filter(Boolean).join('\n\n')
    const confirmed = JSON.stringify(payload(snapshot, Date.now()))
    const expires = Date.now() + 120000
    Alert.alert(describe(snapshot, t) + ' · ' + apps[d.app], summary, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: describe(snapshot, t),
        onPress: () =>
          void run(async () => {
            if (Date.now() > expires || confirmed !== JSON.stringify(payload(snapshot, Date.now())))
              throw Error()
            const result = await sendApproved(snapshot, a.id, life.current.signal)
            if (result === 'rejected') {
              report(t('Could not save changes.'))
              return
            }
            finish(result)
            Alert.alert(apps[snapshot.app], t(result === 'saved' ? 'Done' : 'Check the app before retrying'))
          }),
      },
    ])
  }
  const notice = busy ? (
    <ActivityIndicator color={purple} />
  ) : issue ? (
    <Txt color="#9F3155" font="Bold">
      {issue}
    </Txt>
  ) : null
  if (!draft || !app)
    return (
      <>
        <Txt color={sub}>{t('Review before sending')}</Txt>
        {keys.map((key) => (
          <Row
            key={key}
            title={apps[key]}
            subtext={accounts[key]?.label || describe(blank(key), t)}
            icon={icons[key]}
            tone={tones[key]}
            onPress={() => {
              if (!busy) set(blank(key))
            }}
          />
        ))}
        {notice}
      </>
    )
  const valid = !!payload(draft, Date.now())
  const target = !!account && matches(draft, account)
  const field = (key: 'text' | 'day' | 'clock' | 'minutes', label: string, hint: string, max: number) => (
    <View style={{ flexGrow: 1, flexShrink: 1, gap: 5 }}>
      <Txt size={13} color={sub} font="Bold">
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        testID={'connected-' + key}
        editable={!busy}
        multiline={key === 'text'}
        value={key === 'minutes' ? String(draft.minutes || '') : draft[key]}
        placeholder={hint}
        placeholderTextColor="#70678A"
        maxLength={max}
        style={[
          s.input,
          {
            flex: 0,
            backgroundColor: 'white',
            borderRadius: 16,
            borderColor: '#DED6F2',
            borderWidth: 1,
            minHeight: key === 'text' ? 76 : 48,
            textAlignVertical: key === 'text' ? 'top' : 'center',
          },
        ]}
        onChangeText={(value) => {
          report('')
          set({ ...draft, [key]: key === 'minutes' ? Number(value.replace(/\D/g, '')) : value })
        }}
      />
    </View>
  )
  const tone = tones[app]
  return (
    <>
      <View style={[s.card, { backgroundColor: tints[tone], padding: 16 }]}>
        <Icon n={icons[app]} color={inks[tone]} size={27} />
        <View style={{ flex: 1, gap: 3, marginStart: 12 }}>
          <Txt font="Round" size={21}>
            {apps[app]}
          </Txt>
          <Txt color={inks[tone]} size={14}>
            {account?.label || t('Review before sending')}
          </Txt>
        </View>
      </View>
      {field(
        'text',
        app === 'slack' ? t('Your message') : t('Title'),
        describe(draft, t),
        app === 'slack' ? 700 : 200,
      )}
      {app !== 'slack' && (
        <>
          {field('day', t('Date') + (app === 'tasks' ? ' · ' + t('Optional') : ''), 'YYYY-MM-DD', 10)}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[0, 1, 2].map((n) => {
              const date = new Date()
              date.setDate(date.getDate() + n)
              const day = localTime(date).slice(0, 10)
              return (
                <Tap
                  key={day}
                  disabled={busy}
                  onPress={() => set({ ...draft, day })}
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    paddingVertical: 10,
                    backgroundColor: day === draft.day ? purple : '#EDE8FA',
                  }}
                >
                  <Txt center font="Bold" size={14} color={day === draft.day ? 'white' : purple}>
                    {n === 0 ? t('Today') : day.slice(5)}
                  </Txt>
                </Tap>
              )
            })}
          </View>
        </>
      )}
      {app === 'calendar' && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {field('clock', t('Choose a time'), 'HH:MM', 5)}
            {field('minutes', t('Minutes'), '30', 3)}
          </View>
          <Txt size={14} color={sub}>
            {valid ? display(draft) : 'YYYY-MM-DD · 24h · 1–720'}
          </Txt>
        </>
      )}
      {notice}
      {draft.channel && !target && (
        <Txt color="#9F3155" font="Bold">
          Slack · {draft.channel} ≠ {account?.channel || '—'}
        </Txt>
      )}
      {account && (
        <Action
          disabled={busy || !valid || !target || !live}
          id="review-connected"
          text={describe(draft, t) + ' · ' + apps[app]}
          icon={app === 'slack' ? 'send' : 'check'}
          onPress={() => approve(draft, account)}
        />
      )}
      {!account && inCall ? (
        <Txt color={sub}>{t('Connect after the call')}</Txt>
      ) : (
        <Action
          soft={!!account}
          disabled={busy}
          icon={account ? 'gear' : 'cloud'}
          text={account ? t('Remove from device') : t('Connect') + ' · ' + apps[app]}
          onPress={() => manage(app)}
        />
      )}
      {account && !live && <Action soft text={t('Live replies')} onPress={() => open('live')} />}
      <Action soft disabled={busy} icon="close" text={t('Cancel')} onPress={() => finish('dismissed')} />
    </>
  )
}
