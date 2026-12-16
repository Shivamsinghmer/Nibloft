import { AppMark, AppMarks, marksIn } from './AppMarks'
import React, { useEffect, useRef, useState } from 'react'
import { Alert } from '../services/dialogs'
import { AppState, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { apps, type AppKey } from '../services/connected'
import { formats, type Format } from '../services/workspace'
import type { Automation } from '../services/routineSpec'
import type { Routine } from '../services/day'
import { dailyChecks } from '../services/dailyChecks'
import { dateKey, scheduled, sources } from '../services/digest'
import { planRun, fresh, scheduledDraft, type DailyReport } from '../services/scheduledPlans'
import { Action, Icon, Txt, purple, sub, styles as s } from '../ui'

export function routeName(a: Automation) {
  return (a.route || [])
    .map(
      (key) =>
        formats[key as Format]?.name ||
        apps[key as AppKey] + (key === 'slack' && a.channel ? ' ' + a.channel : ''),
    )
    .join(' → ')
}

type Props = {
  routine: Routine
  report: DailyReport
  accounts: Partial<Record<AppKey, { id: string }>>
  busy: boolean
  refresh: () => void
}
export function ScheduledReview({ routine, report, accounts, busy, refresh }: Props) {
  const { t, briefing: b, review, locale, stop, tasks, approvePlan, busy: saving } = useSession()
  const [checking, wait] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const day = dateKey(b.now)
  const id = planRun(day)
  const prepared = report.prepared
  const hasPlan = tasks.some((task) => task.run === id)
  if (!routine.automation || !routine.sources || scheduled(routine, b.now) === undefined) return null
  const draft = scheduledDraft(routine, report, b.now)
  const valid = (key: AppKey) =>
    accounts[key]?.id === routine.sources?.[key] && fresh(report[key], routine.sources?.[key], b.now)
  const blocks = prepared?.day === day ? prepared.blocks.filter((block) => valid(block.app)) : []
  const stale = sources.some((k) => routine.sources?.[k] && !valid(k))
  const clock = (at: number) =>
    new Date(at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  const names = {
    gmail: 'Unread inbox',
    drive: 'Recent files',
    tasks: 'My tasks',
    slack: 'Message',
    calendar: 'My day',
  }
  const steps = blocks.map(({ app, due }) => ({ title: apps[app] + ' · ' + t(names[app]), due }))
  const disabled = busy || saving || checking
  const approve = () => {
    if (disabled || hasPlan || !steps.length || stale) return
    stop()
    const deadline = Date.now() + 120000
    Alert.alert(
      t('Your reminders'),
      steps.map((step) => (step.due ? clock(step.due) : t('No reminder')) + ' · ' + step.title).join('\n\n'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Save'),
          onPress: async () => {
            if (!mounted.current || AppState.currentState !== 'active') return
            wait(true)
            try {
              const latest = await dailyChecks('cached', routine.sources)
              if (!mounted.current || AppState.currentState !== 'active') return
              if (
                Date.now() > deadline ||
                dateKey(Date.now()) !== day ||
                !latest.prepared ||
                JSON.stringify(latest.prepared.blocks) !== JSON.stringify(blocks) ||
                sources.some((k) => routine.sources?.[k] && !fresh(latest[k], routine.sources[k], Date.now()))
              )
                throw Error()
              if (await approvePlan({ type: 'plan', id, steps }, steps)) Alert.alert(t('My day'), t('Done'))
            } catch {
              Alert.alert(t('Read again'))
            } finally {
              if (mounted.current) wait(false)
            }
          },
        },
      ],
    )
  }
  const launch = () => {
    if (!draft || disabled || !valid(draft.app)) return
    stop()
    review({ type: 'tool', key: 'connected', external: draft })
  }
  return (
    <View style={{ backgroundColor: '#F1EEFF', padding: 16, borderRadius: 23, gap: 12 }}>
      <View style={s.between}>
        <Txt color={purple} font="Round" size={19}>
          {t('Plan my day')}
        </Txt>
        <Icon n="sunrise" color={purple} size={23} />
      </View>
      {routine.automation.plan && (
        <>
          {valid('calendar') &&
            report.calendar?.rows.map((row, i) => (
              <Txt key={i} size={14} color={sub}>
                {row.clock || row.day} · {row.text}
              </Txt>
            ))}
          {!hasPlan &&
            blocks.map(({ app, due }, i) => (
              <View key={app} style={{ backgroundColor: 'white', borderRadius: 15, padding: 12, gap: 5 }}>
                <AppMark name={app} size={16} />
                <Txt font="Bold" color={purple} size={14}>
                  {due ? clock(due) + ' · 30′' : t('No reminder')} · {steps[i].title}
                </Txt>
                <Txt size={14} numberOfLines={2}>
                  {report[app]?.rows.map((row) => row.text).join(' · ')}
                </Txt>
              </View>
            ))}
          {hasPlan ? (
            <Txt color={purple} font="Bold">
              {t('My tasks')} · {t('Done')}
            </Txt>
          ) : blocks.length > 0 ? (
            <Action
              disabled={disabled || stale}
              icon="plan"
              text={b.labels[3] + ' · ' + t('Save')}
              onPress={approve}
            />
          ) : (
            !stale && <Txt color={sub}>{t('Nothing planned yet')}</Txt>
          )}
        </>
      )}
      {routine.automation.route && (
        <>
          <AppMarks names={marksIn(routeName(routine.automation))} />
          <Txt font="Bold">{routeName(routine.automation)}</Txt>
          {prepared?.outcome ? (
            <Txt color={purple}>
              {t(prepared.outcome === 'saved' ? 'Done' : 'Check the app before retrying')}
            </Txt>
          ) : draft && valid(draft.app) ? (
            <Action disabled={disabled} icon="next" text={t('Review before sending')} onPress={launch} />
          ) : (
            !stale && <Txt color={sub}>{t('No results')}</Txt>
          )}
        </>
      )}
      {stale && <Action soft disabled={disabled} icon="refresh" text={t('Read again')} onPress={refresh} />}
    </View>
  )
}
