import { decodeAutomation, service, type ScheduleRequest } from '../services/routineSpec'
import { routeName } from './ScheduledReview'
import { DailyApps, useDailySelection } from './DailyApps'
import { sameSources } from '../services/digest'
import type { Sources } from '../services/day'
import React, { useState } from 'react'
import { View, Switch } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSession } from '../hooks/useSession'
import { dayPlan, atMinute } from '../services/day'
import { Action, Icon, Mascot, Row, Round, Tap, Txt, styles as s, purple, sub, useTheme } from '../ui'
import { VoiceMeter } from './VoiceMeter'

function time(at: number, locale: string) {
  return new Date(at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
}
export function BriefRow({ settings = false }: { settings?: boolean }) {
  const { briefing: b, prefs, locale, open, t } = useSession()
  const when = prefs.routine ? time(atMinute(b.now, b.start), locale) : t('Off')
  return (
    <Row
      icon="sunrise"
      tone={0}
      title={settings ? b.labels[0] : t('Plan my day')}
      subtext={settings ? when : b.labels[0] + ' · ' + when}
      onPress={() => open(settings ? 'routine' : 'brief')}
    />
  )
}

export function RoutineSettings({
  schedule,
  initialMinute,
  checkIn,
  onApplied,
}: {
  schedule?: ScheduleRequest
  initialMinute?: number
  checkIn?: boolean
  onApplied?: () => void
}) {
  const { briefing: b, prefs, t, locale, open, name, lang } = useSession()
  const [heading, daily, check, , , test] = b.labels
  const { mature } = useTheme()
  const [minute, choose] = useState(initialMinute ?? b.start)
  const [afternoon, setAfternoon] = useState(checkIn ?? !!prefs.routine?.afternoon)
  const selection = useDailySelection(schedule?.apps)
  const previous = prefs.routine?.automation
  const [prepare, setPlan] = useState(!!(schedule?.automation.plan || previous?.plan))
  const template = schedule?.automation.route ? schedule.automation : previous
  const [repeat, setRepeat] = useState(!!template?.route)
  const automation = decodeAutomation(
    { plan: prepare, route: repeat ? template?.route : undefined, channel: template?.channel },
    selection.ids,
  )
  const needSource =
    selection.eligible &&
    ((repeat && template?.route && !selection.ids[service(template.route[0])]) ||
      (prepare && !Object.keys(selection.ids).length))
  const changed =
    JSON.stringify(previous) !== JSON.stringify(automation) ||
    !sameSources(selection.ids, prefs.routine?.sources) ||
    minute !== prefs.routine?.minute ||
    afternoon !== prefs.routine?.afternoon
  async function save(enabled: boolean, sources?: Sources) {
    if (
      await b.configure(
        enabled ? { minute, afternoon, sources, automation: sources ? automation : undefined } : undefined,
      )
    ) {
      if (onApplied) {
        onApplied()
        open('')
      } else if (!enabled) open('brief')
    }
  }
  return (
    <>
      <LinearGradient
        colors={mature ? ['#262448', '#4A3C82'] : ['#FFE4AD', '#FFF6DC']}
        style={{ padding: 16, borderRadius: 24, gap: 14 }}
      >
        <View style={s.between}>
          <Txt font="Bold" color={mature ? '#F5F2FF' : '#774812'} size={15}>
            {daily}
          </Txt>
          <Icon n="sunrise" size={25} color={mature ? '#FFDE93' : '#995704'} />
        </View>
        <View style={s.between}>
          <Round icon="back" label="−15" onPress={() => choose(minute < 255 ? 705 : minute - 15)} />
          <Txt
            font="Round"
            size={32}
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ flexShrink: 1 }}
            color={mature ? 'white' : '#55310D'}
          >
            {time(atMinute(b.now, minute), locale)}
          </Txt>
          <Round icon="next" label="+15" onPress={() => choose(minute > 704 ? 240 : minute + 15)} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[360, 420, 480, 540].map((m) => (
            <Tap
              key={m}
              selected={minute === m}
              onPress={() => choose(m)}
              style={{
                backgroundColor: mature
                  ? minute === m
                    ? '#FFF'
                    : '#FFFFFF24'
                  : minute === m
                    ? '#633B17'
                    : '#FFFFFFBF',
                flex: 1,
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: 14,
              }}
            >
              <Txt
                color={mature ? (minute === m ? purple : 'white') : minute === m ? 'white' : '#633B17'}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ flexShrink: 1 }}
                size={14}
                font="Bold"
              >
                {m / 60}:00
              </Txt>
            </Tap>
          ))}
        </View>
      </LinearGradient>
      <View style={[s.between, { gap: 12, paddingHorizontal: 6 }]}>
        <View style={[s.tile, { backgroundColor: '#EEE8FF' }]}>
          <Icon n={b.blocked ? 'mute' : 'bell'} color={purple} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt font="Bold" size={15}>
            {t('Notifications')} · {t(prefs.routine && !b.blocked ? 'On' : 'Off')}
          </Txt>
          <Txt size={13} color={sub}>
            {name} · {heading} · {time(atMinute(b.now, minute), locale)}
          </Txt>
        </View>
      </View>
      <View style={[s.card, s.between, { padding: 14 }]}>
        <View style={{ flex: 1, gap: 5 }}>
          <Txt font="Bold">{check}</Txt>
          <Txt size={14} color={sub}>
            {time(atMinute(b.now, 900), locale)} ·{' '}
            {lang === 1 ? 'If tasks are still open' : lang === 2 ? 'अगर काम बाकी हैं' : t('My tasks')}
          </Txt>
        </View>
        <Switch
          accessibilityLabel={check}
          value={afternoon}
          onValueChange={setAfternoon}
          trackColor={{ true: purple }}
        />
      </View>
      {selection.eligible && (
        <View style={{ backgroundColor: '#F2EFFF', borderRadius: 20, padding: 15, gap: 12 }}>
          <View style={s.between}>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt font="Bold" color={purple}>
                {t('Plan my day')}
              </Txt>
              <Txt size={13} color={sub}>
                {t('Connected apps')} → {b.labels[3]} · {t('Your reminders')}
              </Txt>
            </View>
            <Switch
              accessibilityLabel={t('Plan my day')}
              disabled={b.saving}
              value={prepare}
              onValueChange={setPlan}
              trackColor={{ true: purple }}
            />
          </View>
          {template?.route && (
            <View style={s.between}>
              <Txt color={purple} font="Bold" style={{ flex: 1 }}>
                {routeName(template)}
              </Txt>
              <Switch
                accessibilityLabel={routeName(template)}
                disabled={b.saving}
                value={repeat}
                onValueChange={setRepeat}
                trackColor={{ true: purple }}
              />
            </View>
          )}
          {needSource && (
            <Txt color="#9F3155" size={14}>
              {t('Connect')} · {t('Connected apps')}
            </Txt>
          )}
        </View>
      )}
      {selection.content}
      {b.blocked && (
        <Txt color="#A22D51" size={14}>
          {t('Allow notifications in your device settings to get reminders.')}
        </Txt>
      )}
      {(!prefs.routine || changed || b.blocked) && (
        <Action
          text={
            prefs.routine
              ? t('Save')
              : lang === 1
                ? 'Turn on briefings'
                : lang === 2
                  ? 'सुबह का सार चालू करें'
                  : t('Notifications') + ' · ' + t('On')
          }
          disabled={!!needSource || b.saving || selection.loading || (!changed && !b.blocked)}
          icon="bell"
          onPress={() =>
            selection.confirm(
              [
                daily,
                automation?.plan ? t('Plan my day') : '',
                automation?.route ? routeName(automation) : '',
                time(atMinute(b.now, minute), locale),
                afternoon ? check + ' · ' + time(atMinute(b.now, 900), locale) : '',
              ]
                .filter(Boolean)
                .join(' · '),
              (sources) => void save(true, sources),
            )
          }
        />
      )}
      {prefs.routine && (
        <>
          <Action
            soft
            icon={b.preview > b.now ? 'check' : 'alarm'}
            disabled={b.saving || changed || b.preview > b.now}
            text={b.preview > b.now ? t('Your reminder is set.') : test + ' · ' + t('In 1 minute')}
            onPress={() => void b.configure(prefs.routine, true)}
          />
          <Action
            soft
            icon="close"
            disabled={b.saving}
            text={
              lang === 1
                ? 'Turn off briefings'
                : lang === 2
                  ? 'सुबह का सार बंद करें'
                  : t('Notifications') + ' · ' + t('Off')
            }
            onPress={() => void save(false)}
          />
        </>
      )}
      <Txt center color={sub} size={14}>
        {name} · {t('Your tasks stay on this device.')}
      </Txt>
    </>
  )
}

export function Briefing() {
  const {
    briefing: b,
    t,
    locale,
    prefs,
    who,
    open,
    tasks,
    saveDay,
    busy,
    go,
    say,
    stop,
    recall,
    resumeMemory,
    listening,
    edit,
    select,
    work,
    planMode,
    level,
    live,
    canPlan,
    write,
    draft,
  } = useSession()
  const [duration, setDuration] = useState(b.duration)
  const [skip, setSkip] = useState<string[]>([])
  const [offset, push] = useState(0)
  const [heading, , , suggested, overdue] = b.labels
  const start = Math.max(b.start, new Date(b.now).getHours() * 60 + new Date(b.now).getMinutes()) + offset
  const plan = dayPlan(tasks, b.now, start, duration, skip)
  const first = plan.slots[0]
  const sound =
    b.summary +
    (first
      ? ' ' +
        (first.time < b.now ? overdue : first.suggested ? suggested : t('Your reminders')) +
        ' ' +
        time(first.time, locale) +
        '.'
      : '')
  const month = new Date(b.now).toLocaleDateString(locale, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
  const goal = listening ? undefined : recall.suggestion
  return (
    <>
      <LinearGradient
        colors={level >= 3 ? ['#EFEBFF', '#F1F0FF', '#E4E3FB'] : ['#FFF2CA', '#FFE3BE', '#F0DCFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.6 }}
        style={[s.between, { borderRadius: 25, padding: 14, gap: 3 }]}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <Txt color={level >= 3 ? purple : '#73441E'} font="Bold" size={13}>
            {month}
          </Txt>
          <Txt font="Bold" size={16} style={{ lineHeight: 22 }}>
            {b.summary}
          </Txt>
          <Tap
            style={[s.chip, { alignSelf: 'flex-start', paddingHorizontal: 9 }]}
            onPress={() => say(sound, 1)}
          >
            <Icon n="hear" size={18} color={purple} />
            <Txt style={{ flexShrink: 1 }} color={purple} size={13} font="Bold">
              {' '}
              {t('Read aloud')}
            </Txt>
          </Tap>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Mascot model size={103} who={who} motion={plan.total ? 1 : 4} />
          <VoiceMeter who={who} stop={stop} />
        </View>
      </LinearGradient>
      <Tap
        style={{ padding: 12, backgroundColor: '#ECE7FC', borderRadius: 18 }}
        onPress={() => {
          stop()
          open('routine')
        }}
      >
        <Icon n="sunrise" color={purple} size={21} />
        <Txt font="Bold" size={14} color={purple} style={{ flex: 1, marginHorizontal: 9 }}>
          {heading} · {prefs.routine ? time(atMinute(b.now, b.start), locale) : t('Off')}
        </Txt>
        <Icon n="sliders" color={purple} size={18} />
      </Tap>
      <DailyApps />
      {goal && (
        <Row
          title={t('A quick check-in')}
          icon={goal.task ? 'clock' : 'bookmark'}
          tone={who}
          subtext={goal.task?.name ?? goal.note.text}
          onPress={() => resumeMemory(goal.note.at)}
        />
      )}
      {plan.total > 0 && (
        <View style={[s.between, { marginTop: 5 }]}>
          <Txt font="Round" size={20}>
            {t('Plan my day')}
          </Txt>
          <Txt font="Bold" color={sub} size={14}>
            {plan.total} · {t('My tasks')}
          </Txt>
        </View>
      )}
      {!!plan.flexible.length && (
        <>
          <View style={s.chips}>
            {[10, 20, 25, 45].map((n) => (
              <Tap
                key={n}
                style={[s.chip, duration === n && { backgroundColor: purple }]}
                onPress={() => setDuration(n)}
                selected={duration === n}
              >
                <Txt size={13} font="Bold" color={duration === n ? 'white' : purple}>
                  {n}′
                </Txt>
              </Tap>
            ))}
          </View>
          <View style={s.between}>
            <Txt size={13} color={sub} style={{ flex: 1 }}>
              {t('Take a break')} · 5′
            </Txt>
            <Tap onPress={() => push(offset === 60 ? 0 : offset + 15)} style={{ padding: 6 }}>
              <Icon n="clock" size={16} color={purple} />
              <Txt color={purple} font="Bold" size={13}>
                {' '}
                {t('Start')} +{offset}′
              </Txt>
            </Tap>
            {!!skip.length && (
              <Round icon="refresh" size={33} label={t('Try again')} onPress={() => setSkip([])} />
            )}
          </View>
        </>
      )}
      {plan.slots.map(({ task, time: at, suggested: proposed }) => {
        const late = at < b.now
        const color = late ? '#A03245' : proposed ? purple : '#08745C'
        return (
          <View key={task.id} style={[s.card, s.between, { padding: 12, borderRadius: 18, gap: 8 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt font="Bold" color={color} size={13}>
                {time(at, locale)}
                {proposed ? ' – ' + time(at + duration * 60000, locale) : ''} ·{' '}
                {late ? overdue : proposed ? suggested : t('Your reminders')}
              </Txt>
              <Txt font="Bold" size={16}>
                {task.name}
              </Txt>
            </View>
            {proposed ? (
              <Round
                label={t('Cancel') + ' · ' + task.name}
                icon="close"
                size={36}
                disabled={busy}
                onPress={() => setSkip((v) => [...v, task.id])}
              />
            ) : (
              <>
                <Round
                  label={t('Change')}
                  icon="clock"
                  size={36}
                  disabled={busy}
                  onPress={() => {
                    stop()
                    select(task.id)
                    open('reminder')
                  }}
                />
                <Round
                  label={t('Done')}
                  disabled={busy || !!work}
                  icon="check"
                  size={36}
                  onPress={() => {
                    stop()
                    void edit(task, 'check')
                  }}
                />
              </>
            )}
          </View>
        )
      })}
      {!!plan.remaining && (
        <Txt color={sub} size={14}>
          {t('No reminder')} · {plan.remaining}
        </Txt>
      )}
      {!!plan.suggested.length && (
        <Action
          text={t('Set a reminder') + ' · ' + plan.suggested.length}
          icon="bell"
          disabled={busy || !!work}
          onPress={() => void saveDay(plan.suggested)}
        />
      )}
      {level >= 5 && live && canPlan && !draft && (
        <Action
          soft
          text={t('Plan my day')}
          icon="spark"
          onPress={() => {
            write('')
            planMode(true)
            go('chat')
          }}
        />
      )}
      <Action
        soft
        text={t(plan.total ? 'My day' : 'Add a task')}
        icon={plan.total ? 'plan' : 'plus'}
        onPress={() => go('day')}
      />
    </>
  )
}
