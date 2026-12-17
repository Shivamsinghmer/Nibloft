import { clockMessage } from '../services/deviceClock'
import { BriefRow } from '../components/Briefing'
import { Due, RunSummary } from '../components/AgentCard'
import { LinearGradient } from 'expo-linear-gradient'
import React from 'react'
import { TextInput, View } from 'react-native'
import { Icon, Mascot, Round, Tap, Txt, inks, purple, styles as s, sub } from '../ui'

import { useSession } from '../hooks/useSession'
export function Planner() {
  const { tasks, lang, who, open, review, screen, t, locale, newTask, taskText, select, add, edit, level } =
    useSession()

  const done = tasks.filter((v) => v.done).length
  return (
    <>
      <LinearGradient
        colors={level >= 3 ? ['#EEE9FF', '#DFE7FF'] : ['#EAE0FF', '#FFEBBD']}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={{
          borderRadius: 25,
          paddingStart: 18,
          paddingVertical: level >= 3 ? 16 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <View style={{ flex: 1, gap: 7 }}>
          <Txt color={inks[2]} font="Bold" size={14}>
            {new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}
          </Txt>
          <Txt size={21} font="Round">
            {t(
              !tasks.length
                ? 'Nothing planned yet'
                : tasks.length === done
                  ? 'All done for today'
                  : 'My tasks',
            )}
            {tasks.length > 0 ? '  ' + done + ' / ' + tasks.length : ''}
          </Txt>
          {!!tasks.length && (
            <View style={{ backgroundColor: '#FFFFFFB8', height: 7, borderRadius: 8 }}>
              <View
                style={{
                  backgroundColor: purple,
                  height: 7,
                  width: ((100 * done) / tasks.length + '%') as `${number}%`,
                  borderRadius: 8,
                }}
              />
            </View>
          )}
        </View>
        {level >= 3 ? (
          <View style={{ marginHorizontal: 20 }}>
            <Icon
              n={tasks.length > 0 && done === tasks.length ? 'check' : 'plan'}
              color={purple}
              size={36}
              weight={1.6}
            />
          </View>
        ) : (
          <Mascot who={who} size={122} motion={tasks.length > 0 && done === tasks.length ? 4 : 2} />
        )}
      </LinearGradient>
      <BriefRow />
      <View style={[s.between, s.card, { flexDirection: 'row', padding: 6 }]}>
        <TextInput
          accessibilityLabel={t('New task')}
          returnKeyType="done"
          onSubmitEditing={({ nativeEvent }) => add(nativeEvent.text)}
          style={s.input}
          maxLength={110}
          placeholder={t('Add a task')}
          placeholderTextColor={sub}
          onChangeText={taskText}
          value={newTask}
        />
        <Tap
          label={t('Add')}
          disabled={!newTask.trim()}
          onPress={() => add(newTask)}
          style={[s.tile, { backgroundColor: purple }]}
        >
          <Icon n="plus" color="white" />
        </Tap>
      </View>
      <View style={s.chips}>
        {['Take a break', 'Study', 'Play a game'].map((k) => (
          <Tap key={k} style={s.chip} onPress={() => add(t(k))}>
            <Icon n="plus" color={purple} size={16} />
            <Txt size={14} color={purple} font="Bold">
              {' '}
              {t(k)}
            </Txt>
          </Tap>
        ))}
      </View>
      {tasks.map((v, i) => (
        <React.Fragment key={v.id}>
          {v.run && v.run !== tasks[i - 1]?.run && <RunSummary id={v.run} />}
          <View style={[s.card, s.between, { flexDirection: 'row', padding: 10, gap: 6 }]}>
            <Tap
              selected={v.done}
              label={v.name}
              onPress={() => edit(v, 'check')}
              style={{ flex: 1, paddingVertical: 8 }}
            >
              <View
                style={{
                  borderWidth: 2,
                  borderColor: v.done ? '#14876D' : '#CBC1E2',
                  borderRadius: 12,
                  backgroundColor: v.done ? '#14876D' : 'white',
                  height: 24,
                  width: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {v.done && <Icon n="check" size={18} color="white" />}
              </View>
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
                size={41}
                active={!!v.due}
                label={t('Remind me')}
                onPress={() => {
                  select(v.id)
                  open('reminder')
                }}
              />
            )}
            <Round
              icon="delete"
              size={41}
              label={t('Delete')}
              onPress={() =>
                screen === 'chat' ? review({ type: 'tool', key: 'remove', taskId: v.id }) : edit(v, 'delete')
              }
            />
          </View>
        </React.Fragment>
      ))}
      <Txt color={sub} center size={13}>
        {t('Your tasks stay on this device.')}
      </Txt>
    </>
  )
}
