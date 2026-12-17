import { CallContinuation, callWords } from './CallNotes'
import { Due } from './AgentCard'
import React, { useEffect, useState } from 'react'
import { CloudMemory, CloudSearch } from './CloudMemory'
import { Alert } from '../services/dialogs'
import { View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { Icon, Round, Row, Tap, Txt, inks, purple, styles as s, sub, tints } from '../ui'
import copy from '../data/memory-copy.json'
import { nextStep, type MemoryItem } from '../services/recall'

export function RecallSettings() {
  const { recall, live, language, t, regional, who, locale, clearChat, waiting, resumeMemory, lang, name } =
    useSession()
  const { book, ready, sharing, share, forget, update } = recall
  const { cloud, storage } = recall
  const { chat, calls } = storage.locations
  const [filter, setFilter] = useState<number[]>()
  const [limit, show] = useState(12)
  useEffect(() => {
    setFilter(undefined)
    show(12)
    if (storage.online) cloud.reload()
  }, [cloud.notebook, chat, calls])
  const entries =
    filter && cloud.connected ? filter.flatMap((at) => book.entries.filter((e) => e.at === at)) : book.entries
  const [automatic, home, send] = (copy as Record<string, string[]>)[language[0].split('-')[0]] ?? copy.en
  const shareLabel = send + ' AI'
  function remove(item?: MemoryItem) {
    Alert.alert(
      t('Delete') + ' · ' + t('My memory book'),
      (item
        ? storage.labels[(item.call ? calls : chat) ? 3 : 4] + ' · ' + item.text
        : String(book.entries.length)) +
        '\n\n' +
        t('Clear conversation'),
      [
        { text: t('Cancel') },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => {
            clearChat()
            forget(item?.at)
          },
        },
      ],
    )
  }
  const state = (v: boolean) => (
    <Txt font="Bold" color={v ? purple : sub}>
      {t(v ? 'On' : 'Off')}
    </Txt>
  )
  if (!ready)
    return (
      <>
        <CloudMemory />
      </>
    )
  return (
    <>
      <Row
        icon="bookmark"
        tone={who}
        title={chat ? storage.labels[1] + ' · Auto' : automatic}
        end={state(book.auto)}
        chosen={book.auto}
        onPress={() => {
          const toggle = () => update((v) => ({ ...v, auto: !v.auto }))
          if (chat && !book.auto)
            Alert.alert(storage.labels[1], storage.labels[0] + '?', [
              { text: t('Cancel') },
              { text: t('On'), onPress: toggle },
            ])
          else toggle()
        }}
      />
      {regional && ['en-IN', 'hi-IN', 'hinglish', 'auto'].includes(language[0]) && (
        <Row
          icon="voice"
          tone={who}
          title={calls ? storage.labels[2] + ' · Auto' : callWords(lang).save}
          end={state(!!book.calls)}
          chosen={!!book.calls}
          onPress={() => {
            if (book.calls) update((v) => ({ ...v, calls: undefined }))
            else
              Alert.alert(callWords(lang).title, calls ? storage.labels[0] + '?' : callWords(lang).help, [
                { text: t('Cancel') },
                { text: t('On'), onPress: () => update((v) => ({ ...v, calls: true })) },
              ])
          }}
        />
      )}
      <Row
        icon="sun"
        tone={who}
        title={home}
        end={state(book.prompts)}
        chosen={book.prompts}
        onPress={() => update((v) => ({ ...v, prompts: !v.prompts, dismissed: undefined }))}
      />
      {live && (
        <Row
          icon="cloud"
          title={shareLabel}
          chosen={sharing}
          end={state(sharing)}
          onPress={() => {
            if (sharing) {
              Alert.alert(t('Clear conversation'), shareLabel + ' · ' + t('Off'), [
                { text: t('Cancel') },
                { text: t('Clear conversation'), onPress: () => clearChat() },
              ])
              return
            }
            Alert.alert(
              t('Live replies'),
              shareLabel +
                '?\n\n' +
                t(
                  'Live chat is for adults. Your messages and recent conversation will be sent to the AI provider. Do not include personal details.',
                ),
              [{ text: t('Cancel') }, { text: t('On'), onPress: () => share(true) }],
            )
          }}
        />
      )}
      <CloudMemory />
      {!!book.entries.length && (
        <>
          <View style={s.between}>
            <Txt font="Bold" color={purple}>
              {t('Memory book')} · {entries.length}
              {storage.online ? '' : '/8'}
            </Txt>
            <Tap
              disabled={!!filter || cloud.syncing || cloud.syncError}
              onPress={() => remove()}
              style={{ padding: 9 }}
            >
              <Txt color={sub} font="Bold" size={14}>
                {t('Delete')} · {book.entries.length}
              </Txt>
            </Tap>
          </View>
          {cloud.connected && <CloudSearch filter={setFilter} />}
          {entries.slice(0, limit).map((item) => (
            <View key={item.at} style={[s.card, { gap: 7, padding: 14 }]}>
              <View style={s.between}>
                <Txt size={13} color={sub}>
                  {item.call ? callWords(lang).title : t('Chat')} ·{' '}
                  {storage.labels[(item.call ? calls : chat) ? 3 : 4]} ·{' '}
                  {new Date(item.at).toLocaleDateString(locale, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Txt>
                <Round icon="delete" size={34} label={t('Delete')} onPress={() => remove(item)} />
              </View>
              <Txt selectable>{item.text}</Txt>
              {!!item.reply && (
                <Txt selectable color={sub} size={14}>
                  {name} · {item.reply}
                </Txt>
              )}
              <Tap
                style={[s.chip, { alignSelf: 'flex-start' }]}
                disabled={waiting}
                onPress={() => resumeMemory(item.at)}
              >
                <Icon n="chat" size={17} color={purple} />
                <Txt size={14} color={purple} font="Bold">
                  {' '}
                  {t('Keep chatting')}
                </Txt>
              </Tap>
            </View>
          ))}
          {entries.length > limit && (
            <Tap onPress={() => show(limit + 12)} style={s.chip}>
              <Icon n="down" color={purple} />
              <Txt color={purple}> +{Math.min(12, entries.length - limit)}</Txt>
            </Tap>
          )}
        </>
      )}
      <Txt size={14} font="Bold" color={sub}>
        {t('Your notes')} · {t('Remember on this device')}
      </Txt>
    </>
  )
}

export function Bookmark({ text }: { text: string }) {
  const { recall, t, open } = useSession()
  const saved = recall.book.entries.find((e) => e.text === text)
  return (
    <Round
      icon={saved ? 'check' : 'bookmark'}
      size={33}
      active={!!saved}
      label={saved ? t('My memory book') : recall.destination}
      onPress={() => {
        if (saved) {
          open('memory')
          return
        }
        Alert.alert(recall.destination, text, [
          { text: t('Cancel') },
          { text: t('Save'), onPress: () => recall.keep(text) },
        ])
      }}
    />
  )
}

export function RecallChip() {
  const { recall, open, t, live } = useSession()
  const { book, ready, sharing } = recall
  if (!ready && !recall.cloud.blocked) return null
  return (
    <Tap
      style={[s.chip, { backgroundColor: book.auto ? '#EEE8FF' : 'white' }]}
      onPress={() => open('memory')}
    >
      <Icon n="book" color={purple} size={16} />
      <Txt font="Bold" size={14} color={purple} style={{ marginStart: 6, flexShrink: 1 }}>
        {recall.cloud.blocked ? recall.cloud.copy[0] + ' · ' + t('Try again') : t('My memory book')}
        {book.entries.length ? ' · ' + book.entries.length : ''}
        {recall.cloud.syncError ? ' · ' + t('Try again') : ''}
        {live && sharing ? ' · ' + t('Live replies') : ''}
      </Txt>
    </Tap>
  )
}

export function FollowUp() {
  const {
    recall,
    t,
    who,
    lang,
    planning,
    planMode,
    write,
    draft,
    waiting,
    open,
    live,
    canPlan,
    reviewRelated,
    prepareReminder,
  } = useSession()
  const item = recall.focus
  const related = recall.related
  if (!item) return null
  return (
    <View style={{ gap: 9, borderRadius: 19, padding: 15, backgroundColor: tints[who] }}>
      <View style={s.between}>
        <Txt font="Bold" color={inks[who]} style={{ flex: 1 }}>
          {item.call ? callWords(lang).title : t('A quick check-in')}
        </Txt>
        <Round label={t('Cancel')} icon="close" size={34} onPress={() => recall.select(undefined)} />
      </View>
      <Txt>“{item.text}”</Txt>
      {item.call ? <CallContinuation item={item} /> : <Txt size={15}>{nextStep(item, who, lang, t)}</Txt>}
      {related ? (
        <View style={{ backgroundColor: '#FFFDF8', gap: 7, padding: 12, borderRadius: 14 }}>
          <Txt size={13} font="Bold" color={inks[who]}>
            {t('My day')}
          </Txt>
          <Txt font="Bold">{related.name}</Txt>
          {related.due && <Due due={related.due} />}
          <View style={s.chips}>
            {(['reschedule', 'complete'] as const).map((key) => (
              <Tap
                key={key}
                style={s.chip}
                disabled={waiting || planning}
                onPress={() => reviewRelated(related, key)}
              >
                <Icon n={key === 'complete' ? 'check' : 'clock'} size={16} color={purple} />
                <Txt color={purple} size={14}>
                  {' '}
                  {t(key === 'complete' ? 'Done' : 'Remind me')}
                </Txt>
              </Tap>
            ))}
          </View>
        </View>
      ) : (
        <View style={s.chips}>
          <Tap
            style={s.chip}
            disabled={!!draft || waiting || planning}
            onPress={() => {
              write(live && canPlan ? item.text : item.text.slice(0, 110))
              planMode(true)
            }}
          >
            <Icon n="plan" size={16} color={purple} />
            <Txt color={purple} size={14}>
              {' '}
              {t('Plan my day')}
            </Txt>
          </Tap>
          <Tap style={s.chip} disabled={waiting} onPress={() => prepareReminder(item.text)}>
            <Icon n="bell" size={16} color={purple} />
            <Txt color={purple} size={14}>
              {' '}
              {t('Tomorrow morning')}
            </Txt>
          </Tap>
        </View>
      )}
      {live && !item.call && (
        <Tap style={{ alignSelf: 'flex-start', paddingVertical: 5 }} onPress={() => open('memory')}>
          <Icon n="cloud" size={16} color={purple} />
          <Txt color={purple} size={14}>
            {' '}
            {t('Live replies')} · {t('Memory book')} · {t(recall.sharing ? 'On' : 'Off')}
          </Txt>
        </Tap>
      )}
    </View>
  )
}
