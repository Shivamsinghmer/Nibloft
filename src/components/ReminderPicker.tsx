import React, { useEffect, useState } from 'react'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Keyboard, TextInput, View, Platform } from 'react-native'
import { useSession } from '../hooks/useSession'
import { dueTime, type Task } from '../model'
import { nextClockTime } from '../services/day'
import { Action, Enter, Icon, Tap, Txt, line, purple, sub, styles as s, useTheme } from '../ui'
import { Due } from './AgentCard'

const choices = [1, 10, 60, 0]
const labels = ['In 1 minute', 'In 10 minutes', 'In 1 hour', 'Tomorrow morning']

export function ReminderTimes({
  value,
  choose,
  disabled,
}: {
  value?: number
  choose: (min: number) => void
  disabled: boolean
}) {
  const { locale, t } = useSession()
  const { mature } = useTheme()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000)
    return () => clearInterval(timer)
  }, [])
  return (
    <View style={{ gap: 9 }}>
      <Txt font="Bold" size={15}>
        {t('Choose a time')}
      </Txt>
      {[0, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 8 }}>
          {choices.slice(row, row + 2).map((min, i) => {
            const active = value === min
            const target = new Date(dueTime(now, min))
            const color = active ? 'white' : purple
            return (
              <Tap
                key={min}
                disabled={disabled}
                selected={active}
                style={{
                  flex: 1,
                  padding: 11,
                  justifyContent: 'center',
                  borderRadius: mature ? 16 : 22,
                  borderColor: active ? purple : line,
                  borderWidth: 1,
                  backgroundColor: active ? purple : mature ? 'white' : min ? '#F1ECFF' : '#FFF1CA',
                }}
                onPress={() => {
                  Keyboard.dismiss()
                  choose(min)
                }}
              >
                <View style={{ flex: 1, gap: 5 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: 5,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Icon n={min ? 'clock' : 'sunrise'} size={19} color={color} />
                    {active && (
                      <Enter>
                        <Icon n="check" size={18} color="white" />
                      </Enter>
                    )}
                  </View>
                  <Txt size={14} font="Bold" color={active ? 'white' : undefined}>
                    {t(labels[row + i])}
                  </Txt>
                  <Txt color={active ? '#F0EBFF' : sub} size={13}>
                    {target.toLocaleString(locale, {
                      ...(target.getDate() !== new Date(now).getDate() ? { weekday: 'short' } : {}),
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Txt>
                </View>
              </Tap>
            )
          })}
        </View>
      ))}
    </View>
  )
}

export function ReminderPicker({ task }: { task: Task }) {
  const { t, edit, busy, locale } = useSession()
  const { mature } = useTheme()
  const [minutes, pick] = useState<number>()
  const [text, write] = useState('')
  const [due, setDue] = useState<number>()
  const [expired, flag] = useState(false)
  function setTime(v: string) {
    write(v)
    pick(undefined)
    flag(false)
    setDue(nextClockTime(v, Date.now()))
  }
  const exact = minutes === undefined && !!text.trim()
  return (
    <>
      <View
        style={[
          s.between,
          { padding: 14, backgroundColor: mature ? '#EDE9FD' : '#FFF0CA', borderRadius: mature ? 17 : 24 },
        ]}
      >
        <Icon n="bell" color={purple} size={26} />
        <View style={{ flex: 1, gap: 5 }}>
          <Txt font="Round" size={19}>
            {task.name}
          </Txt>
          {!!task.due && <Due due={task.due} daily={task.daily} />}
        </View>
      </View>
      <ReminderTimes
        value={minutes}
        disabled={busy}
        choose={(m) => {
          pick(m)
          write('')
          setDue(undefined)
          flag(false)
        }}
      />
      {!task.daily && (
        <View style={{ gap: 6 }}>
          <View
            style={[
              s.between,
              {
                paddingStart: 15,
                backgroundColor: 'white',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: exact ? purple : line,
              },
            ]}
          >
            {Platform.OS === 'android' ? (
              <Tap
                label={t('Pick a time')}
                style={s.tile}
                disabled={busy}
                onPress={() => {
                  Keyboard.dismiss()
                  DateTimePickerAndroid.open({
                    mode: 'time',
                    value: new Date(due ?? task.due ?? Date.now() + 3600000),
                    onChange: (event, date) => {
                      if (event.type === 'set' && date)
                        setTime(date.getHours() + ':' + String(date.getMinutes()).padStart(2, '0'))
                    },
                  })
                }}
              >
                <Icon n="alarm" size={26} weight={2.1} color={purple} />
              </Tap>
            ) : (
              <Icon n="alarm" color={purple} />
            )}
            <TextInput
              accessibilityLabel={t('Choose a time') + ' · 24h'}
              placeholder="18:30"
              placeholderTextColor={sub}
              editable={!busy}
              value={text}
              style={[s.input, { paddingHorizontal: 4 }]}
              maxLength={5}
              autoCorrect={false}
              onChangeText={setTime}
            />
            <Txt color={sub} style={{ marginEnd: 14 }} size={13}>
              24h
            </Txt>
          </View>
          {exact && (due || text.length >= 4 || expired) && (
            <Txt
              accessibilityLiveRegion="polite"
              size={14}
              font="Bold"
              color={due && !expired ? purple : '#AB2751'}
            >
              {due && !expired
                ? new Date(due).toLocaleString(locale, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : t('Choose a time') + ' · 00:00 – 23:59'}
            </Txt>
          )}
        </View>
      )}
      <Action
        icon="bell"
        text={t(task.due ? 'Save changes' : 'Set a reminder')}
        disabled={busy || expired || (minutes === undefined && !due)}
        onPress={() => {
          if (minutes !== undefined) void edit(task, minutes)
          else if (due && due > Date.now()) void edit(task, { due })
          else flag(true)
        }}
      />
      {task.alarm && (
        <Action
          disabled={busy}
          soft
          text={t('Remove reminder')}
          icon="close"
          onPress={() => void edit(task, 'remove')}
        />
      )}
    </>
  )
}
