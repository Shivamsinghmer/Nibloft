import React, { useState } from 'react'
import { Keyboard, TextInput, View } from 'react-native'
import { reviewCard, type Card } from '../services/activities'
import { Alert } from '../services/dialogs'
import { useActivity, useLocalDay } from '../hooks/useActivity'
import { useSession } from '../hooks/useSession'
import { Action, Enter, Icon, Round, Tap, Txt, styles as s, line, sub, purple, useTheme } from '../ui'
import { ActivityStatus } from './ActivityStatus'
import { Horizon } from './Horizon'
import { study } from '../data/catalog'
import copy from '../data/activity-copy.json'

export function Flashcards() {
  const { level, lang, t, who, locale } = useSession()
  const { rtl } = useTheme()
  const today = useLocalDay()
  const deck = useActivity<{ cards: Card[]; draft?: Card }>('nibloft.cards.1.' + level + '.' + lang, {
    cards: [],
  })
  const {
    ready,
    data: { cards, draft: editing },
  } = deck
  const [undo, recover] = useState<{ cards: Card[]; queue: number[] }>()
  const [saved, confirm] = useState(false)
  function edit(draft?: Card) {
    deck.save({ cards, draft })
    recover(undefined)
    confirm(false)
  }
  function save(items: Card[]) {
    deck.save({ cards: items })
  }
  const [queue, studyIds] = useState<number[]>([])
  const [shown, reveal] = useState(false)
  const [finished, finish] = useState(false)
  const [response, respond] = useState('')
  const [, , , , title, again, got, due] = copy[lang - 1]
  const prompts = [t('Practice question'), t('Answer from memory')]
  const dueCards = cards.filter((c) => c.due <= today)
  const card = cards.find((c) => c.id === queue[0])
  function reset() {
    Keyboard.dismiss()
    reveal(false)
    respond('')
  }
  function start(list: Card[]) {
    recover(undefined)
    confirm(false)
    reset()
    finish(false)
    studyIds(list.map((c) => c.id))
  }
  function rate(current: Card, ok: boolean) {
    recover({ cards, queue })
    save(cards.map((c) => (c === current && (!ok || c.due <= today) ? reviewCard(c, ok, today) : c)))
    reset()
    const next = queue.slice(1)
    if (!ok) next.push(current.id)
    finish(!next.length)
    studyIds(next)
  }
  const input = [
    s.input,
    {
      flex: 0,
      minHeight: 80,
      maxHeight: 210,
      textAlignVertical: 'top' as const,
      textAlign: rtl ? ('right' as const) : ('left' as const),
      backgroundColor: 'white',
      borderWidth: 1,
      borderColor: line,
      borderRadius: 16,
    },
  ]
  const feedback = (
    <>
      <ActivityStatus state={deck} />
      {undo && (
        <Tap
          label={copy[lang - 1][8]}
          onPress={() => {
            save(undo.cards)
            start([])
            studyIds(undo.queue)
          }}
          style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 10 }}
        >
          <Icon n="refresh" color={purple} size={17} />
          <Txt font="Bold" size={14} color={purple}>
            {' '}
            {copy[lang - 1][8]}
          </Txt>
        </Tap>
      )}
      {saved && !deck.failed && !deck.saving && (
        <Txt color="#08765E" accessibilityLiveRegion="polite" font="Bold" size={14}>
          {copy[lang - 1][9]}
        </Txt>
      )}
    </>
  )
  if (!ready) return <ActivityStatus state={deck} />
  if (editing) {
    const draft = editing
    return (
      <Enter style={{ gap: 10 }}>
        {feedback}
        {(['front', 'back'] as const).map((field, i) => (
          <View style={{ gap: 6 }} key={field}>
            <Txt font="Bold">{i ? copy[lang - 1][10] : prompts[0]}</Txt>
            <TextInput
              multiline
              maxLength={i ? 1500 : 400}
              style={input}
              accessibilityLabel={prompts[i]}
              value={draft[field]}
              onChangeText={(value) => edit({ ...draft, [field]: value })}
            />
          </View>
        ))}
        <Txt color={sub} size={13}>
          {t('Remember on this device')}
        </Txt>
        <Action
          text={t('Save')}
          icon="check"
          disabled={!draft.front.trim() || !draft.back.trim()}
          onPress={() => {
            const item = {
              ...draft,
              id: draft.id || Date.now(),
              front: draft.front.trim(),
              back: draft.back.trim(),
              interval: 0,
              due: today,
            }
            save(draft.id ? cards.map((c) => (c.id === draft.id ? item : c)) : [item, ...cards])
            confirm(true)
            reset()
            finish(false)
          }}
        />
        <Action
          soft
          text={t('Cancel')}
          onPress={() => {
            edit(undefined)
            reset()
          }}
        />
      </Enter>
    )
  }
  if (card)
    return (
      <Enter key={card.id + '-' + card.interval} style={{ gap: 12 }}>
        {feedback}
        <View style={s.between}>
          <Txt font="Bold" color={purple} style={{ flex: 1 }}>
            {title} · {queue.length}
          </Txt>
          <Round label={t('Close')} icon="close" onPress={() => start([])} />
        </View>
        <View style={[s.card, { padding: 18 }]}>
          <Txt font="Round" size={21}>
            {card.front}
          </Txt>
          {shown ? (
            <Enter style={{ gap: 9 }}>
              {!!response && <Txt color={sub}>{response}</Txt>}
              <View style={{ height: 1, backgroundColor: line }} />
              <Txt color="#08765E" font="Bold" selectable>
                {card.back}
              </Txt>
            </Enter>
          ) : (
            <TextInput
              style={input}
              multiline
              maxLength={1500}
              value={response}
              accessibilityLabel={prompts[1]}
              onChangeText={respond}
              placeholder={prompts[1]}
              placeholderTextColor={sub}
            />
          )}
        </View>
        {shown ? (
          <View style={s.between}>
            <View style={{ flex: 1 }}>
              <Action soft text={again} onPress={() => rate(card, false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Action text={got} icon="check" onPress={() => rate(card, true)} />
            </View>
          </View>
        ) : (
          <Action
            text={t('Check your answer')}
            onPress={() => {
              Keyboard.dismiss()
              reveal(true)
            }}
          />
        )}
      </Enter>
    )
  const example = level >= 5 ? study.schoolTasks[12][3] : study.schoolTasks[level === 2 ? 6 : 9][0]
  return (
    <Enter style={{ gap: 12 }}>
      <View
        style={{ padding: 18, gap: 10, borderRadius: 22, overflow: 'hidden', backgroundColor: '#252043' }}
      >
        <Horizon who={who} shaded />
        <Txt color="#FFEAAD" font="Bold" size={14}>
          {title} · {cards.length}
        </Txt>
        <Txt font="Round" size={23} color="white">
          {finished
            ? t('Nice work!')
            : cards.length
              ? due + ' · ' + dueCards.length
              : t('Build a recall card')}
        </Txt>
        {!cards.length ? (
          <Txt color="white">
            {t('Pick a concept from your course. Write a question you could answer without notes.')}
          </Txt>
        ) : (
          <Action
            soft
            text={t('Practice') + ' · ' + (dueCards.length || cards.length)}
            icon="play"
            onPress={() => start(dueCards.length ? dueCards : cards)}
          />
        )}
      </View>
      {feedback}
      <Action
        disabled={!ready}
        text={lang === 1 ? 'Add a flashcard' : t('Add') + ' · ' + t('Recall card')}
        icon="plus"
        onPress={() => edit({ id: 0, front: '', back: '', due: today, interval: 0 })}
      />
      {!cards.length && (
        <Tap
          disabled={!ready}
          style={s.card}
          onPress={() =>
            edit({
              id: 0,
              front: t(example[0]),
              back: t(example[1][example[2]]) + ' · ' + t(example[3]),
              due: today,
              interval: 0,
            })
          }
        >
          <Icon n="book" color={purple} />
          <View style={{ flex: 1, marginHorizontal: 10, gap: 5 }}>
            <Txt color={purple} font="Bold" size={13}>
              {t('Try a study activity')}
            </Txt>
            <Txt>{t(example[0])}</Txt>
          </View>
          <Icon n="next" color={purple} />
        </Tap>
      )}
      {cards.map((c) => (
        <View
          style={[s.between, { borderBottomWidth: 1, borderColor: line, paddingVertical: 6, gap: 4 }]}
          key={c.id}
        >
          <Tap
            rowFeedback
            onPress={() => start([c])}
            style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}
          >
            <View style={{ flex: 1, gap: 5 }}>
              <Txt numberOfLines={2} font="Bold">
                {c.front}
              </Txt>
              <Txt color={sub} size={13}>
                {c.due <= today
                  ? due
                  : new Date(c.due * 86400000).toLocaleDateString(locale, {
                      timeZone: 'UTC',
                      day: 'numeric',
                      month: 'short',
                    })}
              </Txt>
            </View>
          </Tap>
          <Round label={t('Edit')} icon="sliders" onPress={() => edit(c)} />
          <Round
            label={t('Delete')}
            icon="delete"
            onPress={() =>
              Alert.alert(t('Delete'), c.front, [
                { text: t('Cancel'), style: 'cancel' },
                {
                  text: t('Delete'),
                  style: 'destructive',
                  onPress: () => {
                    recover({ cards, queue: [] })
                    confirm(false)
                    finish(false)
                    save(cards.filter((v) => v.id !== c.id))
                  },
                },
              ])
            }
          />
        </View>
      ))}
    </Enter>
  )
}
