import { RecoveryNotice } from './RecoveryNotice'
import { unfinished } from '../services/recovery'
import { clockMessage } from '../services/deviceClock'
import { AppMarks, marksIn } from './AppMarks'
import { WorkActivity } from './WorkActivity'
import { proposalName } from '../services/connected'
import { tools } from '../services/chatTools'
import React, { useState } from 'react'
import { Alert } from '../services/dialogs'
import { ActivityIndicator, TextInput, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { activityNames, type Action, type Plan } from '../services/actions'
import { Icon, Round, Tap, Txt, ink, line, purple, sub, styles as s, tints, inks } from '../ui'

const dailyLabels = [
  '',
  'Daily until done',
  'पूरा होने तक रोज़',
  'Poora hone tak roz',
  'শেষ হওয়া পর্যন্ত প্রতিদিন',
  'પૂર્ણ થાય ત્યાં સુધી દરરોજ',
  'ಮುಗಿಯುವವರೆಗೆ ಪ್ರತಿದಿನ',
  'പൂർത്തിയാകുന്നതുവരെ ദിവസവും',
  'पूर्ण होईपर्यंत रोज',
  'ସରିବା ପର୍ଯ୍ୟନ୍ତ ପ୍ରତିଦିନ',
  'ਪੂਰਾ ਹੋਣ ਤੱਕ ਰੋਜ਼',
  'முடியும் வரை தினமும்',
  'పూర్తయ్యే వరకు రోజూ',
  'A diario hasta completar',
  'Chaque jour jusqu’à la fin',
  'Diariamente até concluir',
  'Täglich bis erledigt',
  'Ogni giorno fino al completamento',
  'Dagelijks tot voltooid',
  'Codziennie do ukończenia',
  'Ежедневно до выполнения',
  'Щодня до виконання',
  'Bitene kadar her gün',
  'يوميًا حتى الإكمال',
  'כל יום עד לסיום',
  'هر روز تا تکمیل',
  'مکمل ہونے تک روزانہ',
  '每天，直到完成',
  '完了まで毎日',
  '완료할 때까지 매일',
  'Setiap hari sampai selesai',
  'ทุกวันจนเสร็จ',
  'Hằng ngày cho đến khi xong',
  'Araw-araw hanggang matapos',
  'Kila siku hadi ikamilike',
  'Setiap hari sehingga selesai',
  'Καθημερινά μέχρι την ολοκλήρωση',
]
export function Due({ due, daily }: { due: number; daily?: boolean }) {
  const { lang, locale } = useSession()
  return (
    <Txt size={12} font="Bold" color={purple}>
      {daily ? dailyLabels[lang] + ' · ' : ''}
      {new Date(due).toLocaleString(locale, {
        ...(!daily ? { month: 'short', day: 'numeric' } : {}),
        hour: 'numeric',
        minute: '2-digit',
      })}
    </Txt>
  )
}
export function AgentCard({ action }: { action: Action }) {
  const { review, t, tasks, who, open, briefing } = useSession()
  if (action.type === 'plan' && tasks.some((v) => v.run === action.id))
    return <RunSummary id={action.id} onPress={() => open('day')} />
  const plan = action.type === 'plan' ? action : undefined
  const status = 'status' in action ? action.status : undefined
  const [title, icon] =
    action.type === 'plan'
      ? [t('My little plan'), 'plan']
      : action.type === 'tool'
        ? [
            action.goal
              ? t('Plan with my apps')
              : action.external
                ? proposalName(action.external)
                : action.key === 'routine' || action.key === 'disableRoutine'
                  ? briefing.labels[0]
                  : action.clearAlert
                    ? t('Remove reminder')
                    : action.key === 'audio'
                      ? t('Voice')
                      : t(tools[action.key][0]),
            tools[action.key][1],
          ]
        : [
            t(activityNames[action.type]),
            { day: 'plan', study: 'cap', game: 'game', memory: 'bookmark', moods: 'smile' }[action.type],
          ]
  const resolved = status === 'saved'
  const tone = resolved ? 1 : who
  const detail =
    plan?.steps[0].title ||
    (action.type === 'tool'
      ? action.expectedName
      : action.type === 'day'
        ? tasks.find((task) => !task.done)?.name
        : undefined)
  const brands =
    action.type === 'tool' && action.services
      ? action.services
      : marksIn(action.type === 'tool' && action.external ? proposalName(action.external) : title)
  return (
    <View style={{ gap: 5 }}>
      <Tap
        disabled={!!status}
        onPress={() => review(action)}
        style={[s.card, { padding: 12, borderRadius: 20, backgroundColor: 'white' }]}
      >
        <View style={{ backgroundColor: tints[tone], padding: 11, borderRadius: 15 }}>
          {brands.length ? (
            <AppMarks names={brands} />
          ) : (
            <Icon n={resolved ? 'check' : status ? 'close' : icon} color={inks[tone]} />
          )}
        </View>
        <View style={{ flex: 1, marginHorizontal: 10, gap: 3 }}>
          <Txt font="Bold" size={15}>
            {title}
            {plan ? ' · ' + plan.steps.length : ''}
          </Txt>
          {detail && (
            <Txt color={sub} size={13} numberOfLines={2}>
              {detail}
            </Txt>
          )}
          {action.type === 'tool' && !!action.newDue && (!status || resolved) && <Due due={action.newDue} />}
        </View>
        {status === 'unknown' ? (
          <Icon n="clock" color="#8C510E" size={20} />
        ) : status ? (
          <Txt color={inks[tone]} size={13} font="Bold">
            {t(resolved ? 'Done' : status === 'removed' ? 'Removed' : 'Cancel')}
          </Txt>
        ) : (
          <Icon n="next" color={inks[tone]} />
        )}
      </Tap>
      {action.type === 'tool' && action.activity && <WorkActivity compact events={action.activity} />}
    </View>
  )
}

export function Review({ plan }: { plan: Plan }) {
  const { t, who, approvePlan, closePlan, open, busy, waiting, level } = useSession()
  const [steps, set] = useState(plan.steps)
  const [editing, edit] = useState(false)
  const [running, run] = useState(false)
  function finish(status: Plan['status']) {
    closePlan(plan.id, status)
    open('')
  }
  async function confirm() {
    if (busy || running || waiting) return
    run(true)
    try {
      if (await approvePlan(plan, steps)) finish('saved')
    } finally {
      run(false)
    }
  }
  return (
    <View
      style={{
        borderColor: line,
        borderWidth: 1.2,
        borderRadius: 22,
        backgroundColor: 'white',
        overflow: 'hidden',
      }}
    >
      <View style={[s.between, { backgroundColor: tints[who], padding: 12 }]}>
        <Icon n="spark" color={inks[who]} size={19} />
        <Txt style={{ flex: 1 }} font="Bold" color={inks[who]} size={15}>
          {t(level >= 3 ? 'My day' : 'My little plan')} · {steps.length}
        </Txt>
        <Tap
          disabled={running}
          onPress={() => edit(!editing)}
          style={{
            paddingHorizontal: 10,
            minHeight: 44,
            justifyContent: 'center',
            borderRadius: 14,
            backgroundColor: '#FFFFFFC9',
            maxWidth: '42%',
          }}
        >
          <Txt color={inks[who]} font="Bold" size={14}>
            {t(editing ? 'Done' : 'Change')}
          </Txt>
        </Tap>
      </View>
      {steps.map((item, i) => (
        <View
          key={i}
          style={[
            s.between,
            { paddingHorizontal: 14, paddingVertical: 11, borderBottomColor: line, borderBottomWidth: 1 },
          ]}
        >
          <View
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: '#F2EEFF',
            }}
          >
            <Txt font="Bold" color={purple} size={14}>
              {i + 1}
            </Txt>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            {editing ? (
              <TextInput
                multiline
                value={item.title}
                maxLength={110}
                style={{
                  fontFamily: 'Body',
                  fontSize: 16,
                  color: ink,
                  backgroundColor: '#F7F5FC',
                  padding: 8,
                  borderRadius: 9,
                }}
                onChangeText={(title) => set((prev) => prev.map((v, k) => (k === i ? { ...v, title } : v)))}
              />
            ) : (
              <Txt size={15}>{item.title}</Txt>
            )}
            {!!item.due && <Due due={item.due} daily={item.daily} />}
            {editing && (
              <View style={[s.chips, { gap: 5 }]}>
                {[
                  [0, 'No reminder'],
                  [10, 'In 10 minutes'],
                  [60, 'In 1 hour'],
                ].map(([mins, label]) => (
                  <Tap
                    key={mins}
                    style={[s.chip, { padding: 6 }]}
                    onPress={() =>
                      set((prev) =>
                        prev.map((v, k) =>
                          k === i
                            ? {
                                ...v,
                                daily: false,
                                due: mins ? Date.now() + Number(mins) * 60000 : undefined,
                              }
                            : v,
                        ),
                      )
                    }
                  >
                    <Txt size={12} color={purple}>
                      {t(String(label))}
                    </Txt>
                  </Tap>
                ))}
              </View>
            )}
          </View>
          {editing && steps.length > 1 ? (
            <Round
              icon="close"
              size={31}
              label={t('Delete')}
              onPress={() => set((prev) => prev.filter((_, k) => i !== k))}
            />
          ) : (
            !!item.due && <Icon n={item.daily ? 'refresh' : 'alarm'} color={purple} size={19} />
          )}
        </View>
      ))}
      <View style={[s.between, { padding: 12 }]}>
        <Tap
          disabled={running}
          style={{ padding: 8, minHeight: 46, justifyContent: 'center', maxWidth: '40%' }}
          onPress={() => finish('dismissed')}
        >
          <Txt color={sub} size={14}>
            {t('Cancel')}
          </Txt>
        </Tap>
        <Tap
          style={{ backgroundColor: purple, borderRadius: 16, flex: 1, padding: 13 }}
          onPress={confirm}
          disabled={waiting || busy || running || steps.some((s) => !s.title.trim())}
        >
          {running ? (
            <ActivityIndicator color="white" />
          ) : (
            <>
              <Icon n="plus" size={17} color="white" />
              <Txt font="Bold" style={{ marginStart: 6, flexShrink: 1 }} size={14} color="white">
                {t('Add to My day')}
              </Txt>
            </>
          )}
        </Tap>
      </View>
    </View>
  )
}

export function RunSummary({ id, onPress }: { id: string; onPress?: () => void }) {
  const {
    tasks,
    undoRun,
    closePlan,
    t,
    busy,
    work,
    reviewWork,
    pausedRuns,
    cancelWork,
    canWork,
    level,
    say,
    speakReply,
    live,
    lang,
  } = useSession()
  const [expanded, expand] = useState(false)
  const items = tasks.filter((v) => v.run === id)
  const done = items.filter((v) => v.done).length
  const output = items.filter((v) => v.result)
  const pending = unfinished(items, id)
  const paused = pending.length > 0 && canWork ? pausedRuns[id] : undefined
  const active = work?.run === id
  const draftLabel = lang === 1 ? 'Prepare drafts' : lang === 2 ? 'मसौदे बनाएं' : t('Start')
  function undo() {
    Alert.alert(t('Delete') + ' · ' + items.length, items.map((v) => v.name).join('\n'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          if (await undoRun(id)) closePlan(id, 'removed')
        },
      },
    ])
  }
  return (
    <View style={{ gap: 8, backgroundColor: '#F1F8F7', borderRadius: 20, padding: 5 }}>
      <View style={[s.between, { padding: 12, borderRadius: 18, backgroundColor: '#DDF8EE' }]}>
        <Tap style={{ flex: 1 }} onPress={onPress || (() => expand(!expanded))}>
          <Icon n="check" color="#096756" size={19} />
          <View style={{ flex: 1, marginStart: 10 }}>
            <Txt font="Bold" size={14} color="#096756">
              {t(onPress ? 'My day' : 'My little plan')} · {done}/{items.length}
            </Txt>
            <Txt size={13} numberOfLines={2}>
              {items.find((v) => !v.done)?.name ?? t('All done for today')}
            </Txt>
            {items.length === 1 && items[0].clock && (
              <Txt size={13} color="#096756">
                {clockMessage(lang, items[0].clock)}
              </Txt>
            )}
          </View>
        </Tap>
        <Round
          icon="delete"
          disabled={busy || active}
          size={36}
          label={t('Delete') + ' · ' + t('My little plan')}
          onPress={undo}
        />
      </View>
      {level >= 5 && (
        <>
          {!!paused && !active && (
            <RecoveryNotice
              id="work-paused"
              symbol={paused === 'timeout' ? 'clock' : 'pause'}
              quiet={paused === 'stopped' || paused === 'background'}
              title={t(
                paused === 'timeout' ? 'Response timed out' : paused === 'stopped' ? 'Stopped' : 'Paused',
              )}
              detail={[
                paused === 'network' ? t('Couldn’t connect. Try again.') : null,
                t('Drafts ready') + ' · ' + output.length + '/' + (pending.length + output.length),
              ]
                .filter(Boolean)
                .join('\n')}
              action={{
                icon: 'play',
                label: t('Continue') + ' · ' + pending.length,
                disabled: !!work || busy,
                press: () => reviewWork(id),
              }}
            />
          )}
          {(active || output.length > 0 || (canWork && pending.length > 0)) && (
            <View style={[s.between, { paddingHorizontal: 8, paddingBottom: 6, flexWrap: 'wrap' }]}>
              {active ? (
                <>
                  <ActivityIndicator color={purple} />
                  <Txt size={14} numberOfLines={2} style={{ flex: 1 }}>
                    {items.find((v) => v.id === work.task)?.name}
                  </Txt>
                  <Round icon="stop" label={t('Stop')} size={44} active onPress={cancelWork} />
                </>
              ) : (
                canWork &&
                !paused &&
                pending.length > 0 && (
                  <Tap
                    disabled={!!work || busy}
                    style={[s.chip, { backgroundColor: purple }]}
                    onPress={() => reviewWork(id)}
                  >
                    <Icon n="spark" size={16} color="white" />
                    <Txt font="Bold" color="white" size={14} style={{ marginStart: 6 }}>
                      {(output.length ? t('Continue') : draftLabel) + ' · ' + pending.length}
                    </Txt>
                  </Tap>
                )
              )}
              {!!output.length && (
                <Tap style={s.chip} onPress={() => expand(!expanded)}>
                  <Txt font="Bold" color={purple} size={14}>
                    {t('Your notes')} · {output.length}
                  </Txt>
                  <Icon n={expanded ? 'close' : 'down'} size={17} color={purple} />
                </Tap>
              )}
            </View>
          )}
          {expanded &&
            output.map((v) => (
              <View key={v.id} style={[s.card, { padding: 13, gap: 6 }]}>
                <View style={s.between}>
                  <Txt font="Bold" color={purple} size={15} style={{ flex: 1 }}>
                    {v.name}
                  </Txt>
                  <Round
                    icon="hear"
                    label={t('Read aloud')}
                    size={34}
                    onPress={() => (live ? void speakReply(v.result!, 1) : say(v.result!, 1))}
                  />
                </View>
                <Txt selectable size={15} style={{ lineHeight: 22 }}>
                  {v.result}
                </Txt>
              </View>
            ))}
        </>
      )}
    </View>
  )
}
