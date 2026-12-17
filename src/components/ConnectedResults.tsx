import { useCallQuestion } from '../hooks/useCallQuestion'
import { choiceIndex } from '../services/callQuestions'
import { AppMark } from './AppMarks'
import React, { useState } from 'react'
import { TextInput, View } from 'react-native'
import { Icon, Round, Tap, Txt, purple, sub, styles as s } from '../ui'
import { useSession } from '../hooks/useSession'
import { formats } from '../services/workspace'
import { searchApp } from '../services/googleReads'
import { apps, type AppKey } from '../services/connected'
import { permittedText, sources } from '../services/digest'
import type { Entry } from '../services/lookups'

export function details(row: Entry, t: (key: string) => string) {
  const status = row.app === 'tasks' ? (row.completed ? t('Done') : t('Open task')) : ''
  return [
    row.sender,
    row.format ? formats[row.format].name : row.kind,
    status,
    row.day,
    row.clock,
    row.minutes ? row.minutes + ' ' + t('Minutes') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function ConnectedResults({
  metadataOnly,
  items,
  openResult,
  write,
  twoWay,
  busy,
  choose,
  copyTo,
  destination,
  proceed,
  continueWith,
  followSpoken,
}: {
  metadataOnly?: boolean
  items: Entry[]
  openResult: (row: Entry) => void
  write: (row: Entry, kind: 'read' | 'reply' | 'edit' | 'share') => void
  twoWay: boolean
  busy: boolean
  choose: (item: Entry) => void
  copyTo: (item: Entry, app: AppKey) => void
  destination?: AppKey
  proceed?: (row: Entry) => void
  continueWith?: (rows: Entry[]) => void
  followSpoken?: (rows: Entry[], text: string) => boolean
}) {
  const { t, say, stop, inCall } = useSession()
  const [query, search] = useState('')
  const [playing, setPlaying] = useState('')
  const filtered = items.filter((row) =>
    [row.text, row.sender].join(' ').toLowerCase().includes(query.toLowerCase().trim()),
  )
  useCallQuestion(
    !busy && (proceed || continueWith) && filtered.length && !playing
      ? continueWith && filtered.length === 1
        ? 'goal'
        : 'choice'
      : undefined,
    (text) => {
      const row = filtered[choiceIndex(text, filtered.length)]
      if (!row && continueWith && followSpoken) return followSpoken(filtered, text)
      if (!row || row.expires <= Date.now()) return false
      if (continueWith) {
        continueWith([row])
        return true
      }
      if (!proceed) return false
      if (!metadataOnly && row.app === 'gmail' && !row.body) openResult(row)
      else {
        if (!metadataOnly && row.app === 'drive' && (!twoWay || (!row.canReadNative && !row.canEditText)))
          return false
        proceed(row)
      }
      return true
    },
    query,
  )
  return (
    <>
      <View style={[s.card, { backgroundColor: 'white', paddingHorizontal: 14 }]}>
        <Icon n="search" color={purple} size={18} />
        <TextInput
          autoCorrect={false}
          placeholderTextColor={sub}
          accessibilityLabel={t('Filter results')}
          style={s.input}
          value={query}
          placeholder={t('Filter results')}
          onChangeText={search}
        />
        <Txt color={purple} font="Bold">
          {filtered.length} / {items.length}
        </Txt>
      </View>
      {!filtered.length && (
        <Txt center color={sub}>
          {t('No results')}
        </Txt>
      )}
      {continueWith && filtered.length > 1 && (
        <Tap
          style={[s.chip, { alignSelf: 'flex-start' }]}
          disabled={busy}
          onPress={() => continueWith(filtered)}
        >
          <Icon n="next" size={17} color={purple} />
          <Txt color={purple} font="Bold">
            {t('Next')} · {filtered.length}
          </Txt>
        </Tap>
      )}
      {filtered.map((row, index) => {
        const subtitle = details(row, t)
        const text = row.text || '—'
        const active = playing === row.id
        return (
          <View
            key={row.id}
            style={{
              gap: 7,
              padding: 14,
              backgroundColor: 'white',
              borderWidth: 1,
              borderColor: '#E3DDF1',
              borderRadius: 18,
            }}
          >
            <View style={s.between}>
              <AppMark name={row.format || row.app} size={17} />
              <Txt size={13} font="Bold" color={purple} style={{ flex: 1 }}>
                {(inCall && proceed) || continueWith ? index + 1 + ' · ' : ''}
                {subtitle}
              </Txt>
              <Round
                label={t(active ? 'Stop' : 'Read aloud')}
                size={36}
                icon={active ? 'stop' : 'hear'}
                disabled={busy}
                onPress={() => {
                  if (active) {
                    stop()
                    setPlaying('')
                    return
                  }
                  setPlaying(row.id)
                  const chunks = Array.from([subtitle, text, row.body].filter(Boolean).join('. '))
                  function speakNext() {
                    if (!chunks.length) return setPlaying('')
                    say(chunks.splice(0, 1800).join(''), 5, speakNext)
                  }
                  speakNext()
                }}
              />
            </View>
            <Txt size={16} font="Bold">
              {text}
            </Txt>
            {row.body && <Txt size={15}>{row.body}</Txt>}
            {!metadataOnly && searchApp(row.app) && !row.body && (!proceed || row.app === 'gmail') && (
              <Tap
                disabled={busy}
                style={[s.chip, { alignSelf: 'flex-start', backgroundColor: '#D7F9F0' }]}
                onPress={() => {
                  stop()
                  setPlaying('')
                  openResult(row)
                }}
              >
                <Icon n={row.app === 'gmail' ? 'book' : 'page'} color="#096756" size={17} />
                <Txt font="Bold" size={14} color="#096756">
                  {t(row.app === 'gmail' ? 'Read email' : 'Open file')}
                </Txt>
              </Tap>
            )}
            {continueWith && (
              <Tap
                style={[s.chip, { alignSelf: 'flex-start', backgroundColor: purple }]}
                disabled={busy}
                onPress={() => continueWith([row])}
              >
                <Txt font="Bold" color="white">
                  {t('Next')} · {t(inCall ? 'Voice' : 'Chat')}
                </Txt>
                <Icon n="next" size={15} color="white" />
              </Tap>
            )}
            {proceed && (metadataOnly || row.app !== 'gmail' || !!row.body) && (
              <Tap
                disabled={
                  busy ||
                  (!metadataOnly &&
                    row.app === 'drive' &&
                    (!twoWay || (!row.canReadNative && !row.canEditText)))
                }
                style={[s.chip, { alignSelf: 'flex-start', backgroundColor: purple }]}
                onPress={() => {
                  stop()
                  setPlaying('')
                  proceed(row)
                }}
              >
                <Txt color="white" font="Bold">
                  {t(!metadataOnly && row.app === 'drive' ? 'Read' : 'Next')}
                </Txt>
                <Icon n="next" color="white" size={16} />
              </Tap>
            )}
            {!proceed && twoWay && searchApp(row.app) && (
              <View style={s.chips}>
                {(['read', 'reply', 'edit', 'share'] as const)
                  .filter((k) =>
                    k === 'read'
                      ? row.canReadNative
                      : k === 'reply'
                        ? row.app === 'gmail'
                        : k === 'edit'
                          ? row.canEditText
                          : row.canInvite,
                  )
                  .map((k) => (
                    <Tap
                      key={k}
                      disabled={busy}
                      onPress={() => write(row, k)}
                      style={[s.chip, { backgroundColor: '#EAE5FF' }]}
                    >
                      <Icon
                        n={k === 'read' ? 'book' : k === 'reply' ? 'back' : k === 'edit' ? 'page' : 'send'}
                        size={15}
                        color={purple}
                      />
                      <Txt font="Bold" color={purple} size={13}>
                        {t(
                          k === 'read'
                            ? 'Read'
                            : k === 'reply'
                              ? 'Reply'
                              : k === 'edit'
                                ? 'Edit'
                                : 'Share file',
                        )}
                      </Txt>
                    </Tap>
                  ))}
              </View>
            )}
            {!proceed && permittedText(row.text) && (
              <View style={s.chips}>
                {sources
                  .filter((k) => k !== row.app && (!destination || k === destination))
                  .map((k) => (
                    <Tap
                      key={k}
                      disabled={busy}
                      onPress={() => copyTo(row, k)}
                      style={[s.chip, { backgroundColor: '#EAE5FF' }]}
                    >
                      <AppMark name={k} size={16} />
                      <Txt font="Bold" color={purple} size={13}>
                        {apps[k]}
                      </Txt>
                    </Tap>
                  ))}
              </View>
            )}
            {!proceed &&
              (row.editable ? (
                <Tap
                  disabled={busy}
                  onPress={() => {
                    stop()
                    setPlaying('')
                    choose(row)
                  }}
                  style={{
                    alignSelf: 'flex-start',
                    backgroundColor: '#F2EDFF',
                    borderRadius: 14,
                    paddingHorizontal: 13,
                    paddingVertical: 9,
                  }}
                >
                  <Txt color={purple} font="Bold" size={14}>
                    {t('Edit')}
                  </Txt>
                  <Icon n="next" color={purple} size={16} />
                </Tap>
              ) : (
                <Txt size={13} color={sub}>
                  {t('Read only')}
                </Txt>
              ))}
          </View>
        )
      })}
    </>
  )
}
