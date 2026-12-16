import { useCallQuestion } from '../hooks/useCallQuestion'
import { reminderAnswer } from '../services/callQuestions'
import React, { useState } from 'react'
import { TextInput, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSession } from '../hooks/useSession'
import { groups, permitted, tools, type Tool, type ToolKey } from '../services/chatTools'
import { Action, Icon, Mascot, Tap, Txt, inks, tints, purple, styles as s, sub } from '../ui'
import memoryCopy from '../data/memory-copy.json'

export function ChatTools() {
  const {
    level,
    restricted,
    t,
    name,
    who,
    review,
    briefing,
    liveEnabled,
    messages,
    draft,
    planMode,
    open,
    listening,
    waiting,
    screen,
  } = useSession()
  function tile(key: ToolKey, index: number) {
    if (
      (key === 'connected' && restricted) ||
      !permitted(key, level) ||
      (key === 'clear' && !messages.length && !draft)
    )
      return null
    const [label, icon] = tools[key]
    const title =
      key === 'routine'
        ? briefing.labels[0]
        : key === 'live' && liveEnabled
          ? t('Return to offline replies')
          : t(label)
    const tone = [2, 1, 0, 2][index % 4]
    return (
      <Tap
        key={key}
        id={'tool-' + key}
        style={[
          s.card,
          {
            width: '48.5%',
            justifyContent: 'center',
            paddingHorizontal: 10,
            paddingVertical: 12,
            borderRadius: 19,
          },
        ]}
        onPress={() => review({ type: 'tool', key })}
      >
        <View style={{ borderRadius: 13, padding: 8, backgroundColor: tints[tone] }}>
          <Icon n={icon} size={19} color={inks[tone]} />
        </View>
        <Txt font="Bold" style={{ flex: 1, marginStart: 8 }} size={14}>
          {title}
        </Txt>
      </Tap>
    )
  }
  return (
    <>
      <LinearGradient
        colors={['#E9E1FF', '#FFF1D1']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[s.between, { paddingStart: 17, paddingEnd: 9, borderRadius: 24 }]}
      >
        <View style={{ flex: 1, gap: 3, paddingVertical: 14 }}>
          <Txt color={purple} size={13} font="Bold">
            {name}
          </Txt>
          <Txt font="Round" size={21}>
            {t('What would help?')}
          </Txt>
        </View>
        <Mascot who={who} size={84} motion={1} />
      </LinearGradient>
      {screen === 'chat' && level >= 5 && !listening && !!messages.length && (
        <Action
          soft
          text={t('Plan my day')}
          disabled={waiting}
          icon="spark"
          onPress={() => {
            open('')
            planMode(true)
          }}
        />
      )}
      {groups.map((items, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Txt font="Bold" color={sub} size={14}>
            {t(['My day', 'A little time for you', 'Your companion'][i])}
          </Txt>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 9 }}
          >
            {items.map(tile)}
          </View>
        </View>
      ))}
    </>
  )
}

export function PermissionRequest({ tool }: { tool: Tool }) {
  const {
    name,
    who,
    t,
    language,
    open,
    update,
    prefs,
    recall,
    briefing,
    resolveTool,
    clearChat,
    disableLive,
    edit,
    tasks,
    busy,
    work,
    stop,
    liveEnabled,
  } = useSession()
  const { key, enabled } = tool
  const task = tasks.find((v) => v.id === tool.taskId && (key === 'remove' || !v.done))
  const [label, icon] = tools[key]
  const destructive = key === 'clear' || key === 'remove' || key === 'live'
  const title =
    (key === 'auto' || key === 'remember') && recall.storage.locations.chat
      ? recall.destination + ' · ' + t('Chat')
      : key === 'live'
        ? t('Return to offline replies')
        : key === 'disableRoutine'
          ? briefing.labels[0]
          : key === 'auto'
            ? ((memoryCopy as Record<string, string[]>)[language[0].split('-')[0]] ?? memoryCopy.en)[0]
            : key === 'audio'
              ? t('Voice')
              : t(label)
  const state =
    key === 'live'
      ? liveEnabled
      : key === 'audio'
        ? prefs.sound
        : key === 'motion'
          ? !prefs.paused
          : key === 'auto'
            ? recall.book.auto
            : !!prefs.routine
  const toggle = enabled !== undefined || key === 'disableRoutine'
  const already = toggle && state === !!enabled
  const confirm = already
    ? t('Done')
    : toggle
      ? t(enabled ? 'On' : 'Off')
      : key === 'live'
        ? t('Clear conversation')
        : key === 'remember'
          ? t('Save')
          : t(label)
  const [pending, setPending] = useState(false)
  const locked = busy || pending || briefing.saving || !!work
  function finish(status: 'saved' | 'dismissed') {
    resolveTool(tool, status)
    open('')
  }
  async function allow() {
    if (locked) return
    setPending(true)
    try {
      if (!already) {
        switch (key) {
          case 'clear':
          case 'live':
            clearChat()
            if (key === 'live') await disableLive()
            open('')
            return
          case 'remember':
            if (!recall.ready || !tool.note || !recall.keep(tool.note)) return
            break
          case 'auto':
            if (!recall.ready) return
            recall.update((book) => ({ ...book, auto: !!enabled }))
            break
          case 'audio':
            if (!enabled) stop()
            update({ sound: !!enabled })
            break
          case 'motion':
            update({ paused: !enabled })
            break
          case 'disableRoutine':
            if (!(await briefing.configure())) return
            break
          case 'remove':
          case 'complete':
            if (!task || !(await edit(task, key === 'remove' ? 'delete' : 'check'))) return
            break
          default:
            return
        }
      }
      finish('saved')
    } finally {
      setPending(false)
    }
  }
  if (tool.taskId && !task) return <Action text={t('My tasks')} onPress={() => open('day')} />
  if (key === 'live' && !liveEnabled) return <Action text={t('Live replies')} onPress={() => open('live')} />
  return (
    <>
      <View style={[s.card, { padding: 17, gap: 14 }]}>
        <View style={s.between}>
          <View style={{ padding: 12, borderRadius: 16, backgroundColor: tints[who] }}>
            <Icon color={inks[who]} n={icon} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt color={purple} font="Bold" size={13}>
              {name}
            </Txt>
            <Txt font="Bold" size={18}>
              {title}
            </Txt>
          </View>
        </View>
        {tool.note && <Txt selectable>{tool.note}</Txt>}
        {task && (
          <Txt selectable>
            {task.name}
            {task.alarm ? ' · ' + t('Remove reminder') : ''}
          </Txt>
        )}
        {(key === 'clear' || key === 'live') && <Txt color={sub}>{t('End this chat?')}</Txt>}
        {(key === 'auto' || key === 'remember') && <Txt color={sub}>{recall.destination}</Txt>}
        {toggle && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Txt color={sub}>{t(state ? 'On' : 'Off')}</Txt>
            {!already && (
              <>
                <Icon n="arrow" size={18} color={purple} />
                <Txt color={purple} font="Bold">
                  {confirm}
                </Txt>
              </>
            )}
          </View>
        )}
      </View>
      <Tap
        disabled={locked || ((key === 'auto' || key === 'remember') && !recall.ready)}
        id="allow-tool"
        onPress={() => void allow()}
        style={{ padding: 16, borderRadius: 20, backgroundColor: destructive ? '#AD2852' : purple }}
      >
        <Icon n={destructive ? 'delete' : 'check'} color="white" />
        <Txt color="white" font="Bold" style={{ marginStart: 8, flexShrink: 1 }}>
          {confirm}
        </Txt>
      </Tap>
      <Action soft disabled={locked} icon="close" text={t('Cancel')} onPress={() => finish('dismissed')} />
    </>
  )
}

export function ComposeReminder() {
  const { t, open, propose, waiting, busy, request, inCall, saveVoiceReminder } = useSession()
  const [title, write] = useState(
    inCall && request?.type === 'tool' && request.key === 'compose' ? request.note || '' : '',
  )
  useCallQuestion(busy || waiting ? undefined : title.trim() ? 'when' : 'reminder', (text) => {
    if (!title.trim()) {
      if (text.length > 110) return false
      write(text)
      return true
    }
    const plan = reminderAnswer(title, text, Date.now())
    if (!plan) return false
    open('')
    void saveVoiceReminder(plan)
    return true
  })
  const [minutes, pick] = useState(10)
  return (
    <>
      <View style={[s.card, { padding: 14, gap: 12 }]}>
        <TextInput
          accessibilityLabel={t('New task')}
          multiline
          value={title}
          onChangeText={write}
          placeholderTextColor={sub}
          maxLength={110}
          placeholder={t('Add a task')}
          style={[s.input, { flex: 0, minHeight: 54 }]}
        />
        <Txt font="Bold" color={purple}>
          {t('Choose a time')}
        </Txt>
        <View style={s.chips}>
          {[1, 10, 60, 0].map((m, i) => (
            <Tap
              key={m}
              selected={minutes === m}
              style={[s.chip, m === minutes && { backgroundColor: purple }]}
              onPress={() => pick(m)}
            >
              <Txt color={m === minutes ? 'white' : purple} size={14} font="Bold">
                {t(['In 1 minute', 'In 10 minutes', 'In 1 hour', 'Tomorrow morning'][i])}
              </Txt>
            </Tap>
          ))}
        </View>
      </View>
      <Action
        text={t('Next')}
        icon="arrow"
        disabled={!title.trim() || waiting || busy}
        onPress={() => {
          open('')
          propose(title.trim(), minutes)
        }}
      />
    </>
  )
}
