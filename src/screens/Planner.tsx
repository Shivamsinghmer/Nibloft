import { clockMessage } from '../services/deviceClock'
import { BriefRow } from '../components/Briefing'
import { Due, RunSummary } from '../components/AgentCard'
import { Check, Progress } from '../components/StageControls'
import { Horizon } from '../components/Horizon'
import { Alert } from '../services/dialogs'
import { LinearGradient } from 'expo-linear-gradient'
import React, { useState } from 'react'
import type { Task } from '../model'
import copy from '../data/activity-copy.json'
import { StyleSheet, TextInput, View } from 'react-native'
import { Enter, Icon, Mascot, Round, Tap, Txt, line, purple, styles as s, sub } from '../ui'

import { useSession } from '../hooks/useSession'
export function Planner() {
  const {
    tasks,
    lang,
    who,
    open,
    review,
    screen,
    t,
    locale,
    newTask,
    taskText,
    select,
    add,
    edit,
    restoreTask,
    level,
    busy,
  } = useSession()

  const [removed, remember] = useState<{ task: Task; index: number }>()
  const mature = level >= 3
  const done = tasks.filter((v) => v.done).length
  return (
    <>
      <View
        style={{
          borderRadius: mature ? 23 : 30,
          overflow: 'hidden',
          backgroundColor: mature ? '#282347' : '#FFF1CE',
        }}
      >
        {mature ? (
          <Horizon who={who} />
        ) : (
          <LinearGradient
            colors={['#FFEDB9', '#FFDFD6', '#EAE0FF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingStart: 18,
            paddingEnd: mature ? 18 : 3,
            paddingVertical: mature ? 19 : 6,
            gap: 6,
          }}
        >
          <View style={{ flex: 1, gap: 8 }}>
            <Txt color={mature ? '#D7D1FB' : '#79421D'} font="Bold" size={14}>
              {new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}
            </Txt>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <Txt
                size={mature ? 22 : 23}
                font="Round"
                color={mature ? 'white' : undefined}
                style={{ flexShrink: 1 }}
              >
                {t(
                  !tasks.length
                    ? 'Nothing planned yet'
                    : tasks.length === done
                      ? 'All done for today'
                      : 'My tasks',
                )}
              </Txt>
              {!!tasks.length && (
                <Enter key={done}>
                  <Txt
                    style={{ fontVariant: ['tabular-nums'] }}
                    color={mature ? '#9FFAE2' : purple}
                    size={17}
                    font="Bold"
                  >
                    {done} / {tasks.length}
                  </Txt>
                </Enter>
              )}
            </View>
            {!!tasks.length && <Progress count={done} total={tasks.length} light={mature} />}
          </View>
          {!mature && (
            <Mascot
              who={who}
              size={110}
              motion={tasks.length > 0 && done === tasks.length ? 4 : 2}
              beat={done}
            />
          )}
        </View>
        <View style={{ marginHorizontal: 10, marginBottom: 10 }}>
          <BriefRow />
        </View>
      </View>
      <View style={[s.between, s.card, { padding: 5, borderRadius: mature ? 18 : 24, gap: 2 }]}>
        <TextInput
          accessibilityLabel={t('New task')}
          returnKeyType="done"
          onSubmitEditing={({ nativeEvent }) => add(nativeEvent.text)}
          style={[s.input, { paddingHorizontal: 12 }]}
          maxLength={110}
          placeholder={t('Add a task')}
          placeholderTextColor={sub}
          onChangeText={taskText}
          value={newTask}
        />
        <Tap
          label={t('Add')}
          disabled={busy || !newTask.trim()}
          onPress={() => add(newTask)}
          style={[s.tile, { backgroundColor: purple }]}
        >
          <Icon n="plus" color="white" />
        </Tap>
      </View>
      {removed && (
        <Enter style={[s.between, { paddingStart: 14, backgroundColor: '#EDE7FF', borderRadius: 16 }]}>
          <Txt style={{ flex: 1 }} numberOfLines={2}>
            {removed.task.name}
          </Txt>
          <Tap
            disabled={busy}
            style={{ padding: 13 }}
            onPress={() => {
              restoreTask(removed.task, removed.index)
              remember(undefined)
            }}
          >
            <Icon n="refresh" size={16} color={purple} />
            <Txt font="Bold" color={purple}>
              {' '}
              {copy[lang - 1][8]}
            </Txt>
          </Tap>
          <Tap label={t('Close')} style={s.tile} onPress={() => remember(undefined)}>
            <Icon n="close" size={18} />
          </Tap>
        </Enter>
      )}
      {!newTask.trim() && !tasks.length && (
        <View style={s.chips}>
          {['Take a break', 'Study', 'Play a game'].map((k) => (
            <Tap
              key={k}
              disabled={busy}
              style={[s.chip, { minHeight: 44, justifyContent: 'center' }]}
              onPress={() => add(t(k))}
            >
              <Icon n="plus" color={purple} size={16} />
              <Txt size={14} color={purple} font="Bold">
                {' '}
                {t(k)}
              </Txt>
            </Tap>
          ))}
        </View>
      )}
      <View style={{ gap: mature ? 0 : 9 }}>
        {tasks.map((v, i) => (
          <React.Fragment key={v.id}>
            {v.run && v.run !== tasks[i - 1]?.run && <RunSummary id={v.run} />}
            <Enter
              style={[
                s.between,
                mature
                  ? { borderBottomWidth: 1, borderBottomColor: line, paddingVertical: 8 }
                  : {
                      backgroundColor: 'white',
                      borderWidth: 1,
                      borderColor: line,
                      borderRadius: 22,
                      padding: 9,
                    },
                { gap: 3 },
              ]}
            >
              <Tap
                rowFeedback
                checked={v.done}
                disabled={busy}
                label={v.name}
                onPress={() => edit(v, 'check')}
                style={{ flex: 1, paddingVertical: 8, minHeight: 46, justifyContent: 'center' }}
              >
                <Check done={v.done} />
                <View style={{ flex: 1, marginStart: 10 }}>
                  <Txt font="Bold" style={v.done ? { textDecorationLine: 'line-through', color: sub } : {}}>
                    {v.name}
                  </Txt>
                  {!!v.due && <Due due={v.due} daily={v.daily} />}
                  {v.clock && (
                    <Txt size={13} color={sub}>
                      {clockMessage(lang, v.clock)}
                    </Txt>
                  )}
                </View>
              </Tap>
              {!v.done && (
                <Round
                  icon="bell"
                  size={44}
                  disabled={busy}
                  active={!!v.due}
                  label={t('Remind me') + ' · ' + v.name}
                  onPress={() => {
                    select(v.id)
                    open('reminder')
                  }}
                />
              )}
              <Tap
                label={t('Delete') + ' · ' + v.name}
                disabled={busy}
                style={[s.tile, { width: 44 }]}
                onPress={() => {
                  if (screen === 'chat') review({ type: 'tool', key: 'remove', taskId: v.id })
                  else
                    Alert.alert(t('Delete'), v.name, [
                      { text: t('Cancel'), style: 'cancel' },
                      {
                        text: t('Delete'),
                        style: 'destructive',
                        onPress: async () => {
                          if (await edit(v, 'delete'))
                            remember(
                              !v.run && !v.alarm && !v.due && !v.clock && !v.result && !v.daily
                                ? { task: v, index: i }
                                : undefined,
                            )
                        },
                      },
                    ])
                }}
              >
                <Icon n="delete" size={20} color={sub} />
              </Tap>
            </Enter>
          </React.Fragment>
        ))}
      </View>
      <Txt color={sub} center size={13}>
        {t('Your tasks stay on this device.')}
      </Txt>
    </>
  )
}
