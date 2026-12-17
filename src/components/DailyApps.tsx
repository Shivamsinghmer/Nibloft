import { AppMark, AppMarks } from './AppMarks'
import React, { useEffect, useState } from 'react'
import { Alert } from '../services/dialogs'
import { ActivityIndicator, Switch, View } from 'react-native'
import consent from '../data/daily-copy.json'
import { useSession } from '../hooks/useSession'
import { accountFor } from '../services/accounts'
import { apps, blank, type AppKey } from '../services/connected'
import { sources, freeSlot, transfer, dateKey, type Highlight } from '../services/digest'
import { dailyChecks } from '../services/dailyChecks'
import { ScheduledReview } from './ScheduledReview'
import type { DailyReport } from '../services/scheduledPlans'
import type { Sources } from '../services/day'
import { Action, Icon, Tap, Txt, Round, inks, tints, purple, sub, styles as s } from '../ui'

type Available = Partial<Record<AppKey, { id: string; label: string }>>
function useAccounts(enabled: boolean) {
  const [accounts, set] = useState<Available>()
  useEffect(() => {
    if (!enabled) return
    let active = true
    const result: Available = {}
    void Promise.all(
      sources.map(async (app) => {
        const a = await accountFor(app)
        if (a && (app !== 'slack' || a.twoWay)) result[app] = { id: a.id, label: a.label }
      }),
    )
      .then(() => {
        if (active) set(result)
      })
      .catch(() => {
        if (active) set({})
      })
    return () => {
      active = false
    }
  }, [enabled])
  return { accounts: accounts || {}, loading: enabled && !accounts }
}
function sourceNames(ids: Sources, accounts: Available) {
  return sources
    .filter((k) => ids[k] && accounts[k]?.id === ids[k])
    .map((k) => apps[k] + ' · ' + accounts[k]!.label)
    .join('\n')
}
export function useDailySelection(proposed?: AppKey[]) {
  const { prefs, t, live, level, restricted, open, lang, briefing: b } = useSession()
  const eligible = level >= 5 && !restricted
  const { accounts, loading } = useAccounts(eligible)
  const [chosen, change] = useState<Sources>(prefs.routine?.sources || {})
  const [expanded, expand] = useState(!!proposed?.length || !!prefs.routine?.sources)
  useEffect(() => {
    if (!proposed || loading || !live || !eligible) return
    change((old) => {
      const next = { ...old }
      for (const app of proposed) if (accounts[app]) next[app] = accounts[app]?.id
      return next
    })
  }, [loading, proposed, live, eligible])
  const ids: Sources = {}
  for (const app of sources) if (chosen[app] && accounts[app]?.id === chosen[app]) ids[app] = chosen[app]
  const selectedApps = sources.filter((k) => ids[k])
  const content = eligible ? (
    <View style={{ gap: 9 }}>
      <Tap
        onPress={() => expand((v) => !v)}
        selected={expanded}
        label={t('Connected apps')}
        style={[s.card, { padding: 13 }]}
      >
        <AppMarks names={selectedApps.length ? selectedApps : [...sources]} size={21} />
        <Txt font="Bold" size={16} style={{ flex: 1, marginHorizontal: 10 }}>
          {t('Connected apps')}
        </Txt>
        <Icon n={expanded ? 'down' : 'next'} color={purple} size={18} />
      </Tap>
      {(expanded || selectedApps.length > 0) && (
        <Txt color={sub} size={14}>
          {consent[lang - 1]}
        </Txt>
      )}
      {expanded &&
        sources.map((key) => {
          const a = accounts[key]
          const selected = !!ids[key]
          return (
            <View key={key} style={[s.between, { paddingVertical: 6, paddingHorizontal: 8, gap: 12 }]}>
              <AppMark name={key} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt font="Bold" size={15}>
                  {apps[key]}
                  {key === 'gmail'
                    ? ' · ' + t('Unread inbox')
                    : key === 'drive'
                      ? ' · ' + t('Recent files')
                      : ''}
                </Txt>
                {a ? (
                  <Txt size={13} color={sub}>
                    {a.label}
                  </Txt>
                ) : null}
              </View>
              {!a ? (
                <Tap
                  style={{ minHeight: 44, justifyContent: 'center' }}
                  onPress={() =>
                    open('connected', {
                      type: 'tool',
                      key: 'connected',
                      external: { ...blank(key), lookup: {} },
                    })
                  }
                >
                  <Txt font="Bold" color={purple} size={14}>
                    {t('Connect')}
                  </Txt>
                  <Icon n="next" color={purple} size={15} />
                </Tap>
              ) : (
                <Switch
                  accessibilityLabel={apps[key]}
                  disabled={b.saving || !a || (!live && !selected)}
                  value={selected}
                  trackColor={{ true: purple }}
                  onValueChange={(value) => change({ ...chosen, [key]: value ? a?.id : undefined })}
                />
              )}
            </View>
          )
        })}
      {expanded && !live && (
        <Action soft icon="cloud" text={t('Live replies')} onPress={() => open('live')} />
      )}
    </View>
  ) : null
  function confirm(when: string, save: (approved?: Sources) => void) {
    if (!Object.keys(ids).length) return save()
    if (!live) {
      Alert.alert(t('Live replies'))
      return
    }
    Alert.alert(
      b.labels[0],
      [
        when,
        sourceNames(ids, accounts),
        consent[lang - 1],
        t('Read only') + ' · ' + t('Review before sending'),
      ].join('\n\n'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Save'), onPress: () => save(ids) },
      ],
    )
  }
  return { ids, content, confirm, loading, eligible }
}

export function DailyApps() {
  const {
    prefs,
    review,
    t,
    live,
    level,
    restricted,
    stop,
    say,
    briefing: b,
    open,
    tasks,
    locale,
  } = useSession()
  const eligible = live && level >= 5 && !restricted
  const ids = prefs.routine?.sources
  const { accounts, loading } = useAccounts(eligible)
  const [report, set] = useState<DailyReport>({})
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [speaking, play] = useState(false)
  const day = dateKey(b.now)
  const tick = Math.floor(b.now / 60000)
  useEffect(() => {
    if (!eligible || !ids) return
    let active = true
    void dailyChecks('scheduled', ids)
      .then((r) => {
        if (active) set(r)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [eligible, ids, tick])
  if (level < 5 || restricted) return null
  if (!ids || !live)
    return (
      <Action
        soft
        icon="cloud"
        text={t('Connected apps') + ' · ' + b.labels[0]}
        onPress={() => open('routine')}
      />
    )
  function refresh() {
    if (!ids || busy) return
    const names = sourceNames(ids, accounts)
    if (!names) return open('routine')
    Alert.alert(t('Read again'), names + '\n\n' + t('Read only'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Read'),
        onPress: () => {
          wait(true)
          fail(false)
          void dailyChecks('approved', ids)
            .then(set)
            .catch(() => fail(true))
            .finally(() => wait(false))
        },
      },
    ])
  }
  function propose(source: AppKey, row: Highlight, target: AppKey) {
    const sourceId = ids?.[source]
    if (!sourceId || sourceId !== accounts[source]?.id) return
    const slot = freeSlot(
      valid('calendar'),
      Date.now(),
      tasks.flatMap((v) => (v.done || !v.due ? [] : [v.due])),
    )
    const draft = transfer(source, row, target, Date.now(), slot)
    stop()
    review({ type: 'tool', key: 'connected', external: { ...draft, sourceId } })
  }
  const visible = sources.filter((k) => ids[k])
  const valid = (app: AppKey) => {
    const item = report[app]
    return item &&
      item.day === day &&
      item.accountId === accounts[app]?.id &&
      item.accountId === ids[app] &&
      !item.failed
      ? item
      : undefined
  }
  const suggestion = freeSlot(
    valid('calendar'),
    b.now,
    tasks.flatMap((v) => (v.done || !v.due ? [] : [v.due])),
  )
  const summary = visible
    .map((k) => {
      const data = valid(k)
      if (!data) return ''
      return (
        apps[k] +
        '. ' +
        data.count +
        '. ' +
        data.rows.map((v) => [v.clock || v.day, v.text].join(' ')).join('. ')
      )
    })
    .filter(Boolean)
    .join('. ')
  return (
    <View style={{ gap: 10 }}>
      <View style={s.between}>
        <Txt font="Round" size={20} style={{ flex: 1 }}>
          {t('Connected apps')}
        </Txt>
        {busy || loading ? (
          <ActivityIndicator color={purple} />
        ) : (
          <Round icon="refresh" label={t('Read again')} onPress={refresh} />
        )}
        {!!summary && (
          <Round
            icon={speaking ? 'stop' : 'hear'}
            label={t(speaking ? 'Stop' : 'Read aloud')}
            onPress={() => {
              if (speaking) {
                stop()
                play(false)
                return
              }
              play(true)
              say(summary, 1, () => play(false))
            }}
          />
        )}
      </View>
      {error && <Txt color="#9F3155">{t('Couldn’t connect. Try again.')}</Txt>}
      {prefs.routine?.automation && !loading && (
        <ScheduledReview
          report={report}
          routine={prefs.routine}
          accounts={accounts}
          refresh={refresh}
          busy={busy}
        />
      )}
      {visible.map((key) => {
        const data = valid(key),
          tone = sources.indexOf(key) % 3
        const target: AppKey = key === 'tasks' ? 'calendar' : 'tasks'
        const available = accounts[key]?.id === ids[key]
        const options = [
          target,
          ...(key === 'slack' || key === 'gmail' || key === 'drive'
            ? ['calendar' as const]
            : ['slack' as const]),
        ].filter((k) => accounts[k])
        const choose = (row: Highlight) => {
          if (options.length === 1) return propose(key, row, options[0])
          Alert.alert(apps[key], row.text, [
            { text: t('Cancel'), style: 'cancel' },
            ...options.map((k) => ({ text: apps[k], onPress: () => propose(key, row, k) })),
          ])
        }
        return (
          <View
            key={key}
            style={{
              backgroundColor: 'white',
              padding: 14,
              borderRadius: 19,
              borderColor: '#E7DFF5',
              borderWidth: 1,
              gap: 10,
            }}
          >
            <Tap
              onPress={() => {
                stop()
                if (!available) return open('routine')
                review({
                  type: 'tool',
                  key: 'connected',
                  external: {
                    ...blank(key),
                    lookup:
                      key === 'calendar' ? { day } : key === 'gmail' ? { query: 'in:inbox is:unread' } : {},
                  },
                })
              }}
            >
              <View style={{ padding: 9, borderRadius: 13, backgroundColor: tints[tone] }}>
                <AppMark name={key} />
              </View>
              <View style={{ flex: 1, marginHorizontal: 10, gap: 3 }}>
                <Txt font="Bold">
                  {apps[key]}
                  {data ? ' · ' + data.count + (data.full ? '+' : '') : ''}
                </Txt>
                <Txt color={sub} size={13}>
                  {!available
                    ? t('Connect')
                    : data
                      ? new Date(data.at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) +
                        ' · ' +
                        (key === 'tasks'
                          ? t('Open task')
                          : key === 'slack'
                            ? '24h'
                            : key === 'gmail'
                              ? t('Unread inbox')
                              : key === 'drive'
                                ? t('Recent files')
                                : t('Today'))
                      : report[key]?.failed
                        ? t('Couldn’t connect. Try again.')
                        : t('Read again')}
                </Txt>
              </View>
              <Icon n="next" color={sub} size={18} />
            </Tap>
            {data?.rows.map((row, i) => (
              <View key={i} style={{ gap: 6 }}>
                <Tap
                  disabled={!options.length}
                  style={{ gap: 9, paddingVertical: 6 }}
                  onPress={() => choose(row)}
                >
                  {!!(row.day || row.clock) && (
                    <Txt
                      color={row.day && row.day < day && key === 'tasks' ? '#A22D51' : purple}
                      font="Bold"
                      size={13}
                    >
                      {row.clock || row.day.slice(5)}
                    </Txt>
                  )}
                  <Txt size={15} style={{ flex: 1 }}>
                    {row.text}
                  </Txt>
                  {!!options.length && <Icon n="arrow" color={purple} size={18} />}
                </Tap>
                {!i && options.length > 0 && (
                  <Tap
                    style={{ padding: 12, backgroundColor: tints[tone], borderRadius: 14, gap: 10 }}
                    onPress={() => propose(key, row, options[0])}
                  >
                    <View style={{ flex: 1, gap: 3 }}>
                      <Txt font="Bold" size={13} color={inks[tone]}>
                        {b.labels[3]} ·{' '}
                        {options[0] === 'calendar'
                          ? t('Add event')
                          : options[0] === 'tasks'
                            ? t('Add a task')
                            : t('Review before sending')}
                      </Txt>
                      <Txt size={14}>
                        {apps[options[0]]}
                        {options[0] === 'calendar' && suggestion
                          ? ' · ' + suggestion + ' · 30 ' + t('Minutes')
                          : ''}
                      </Txt>
                    </View>
                    <AppMark name={options[0]} size={16} />
                  </Tap>
                )}
              </View>
            ))}
          </View>
        )
      })}
    </View>
  )
}
