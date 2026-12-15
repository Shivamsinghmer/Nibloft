import React from 'react'
import { Alert } from 'react-native'
import { BuddyList, MoodRow, Stages } from '../components/Choices'
import { languages, study } from '../data/catalog'
import { LiveConnection } from '../components/LiveConnection'
import { Briefing, RoutineSettings, BriefRow } from '../components/Briefing'
import { Memory } from '../components/Memory'
import { Action, Mascot, Row, Txt, purple, sub } from '../ui'

import { useSession } from '../hooks/useSession'
export function Settings() {
  const {
    prefs,
    panel,
    reduce,
    lang,
    level,
    who,
    update,
    open,
    changeProfile,
    t,
    name,
    language,
    provider,
    messages,
    live,
    connect,
    clearChat,
    recall,
    choose,
    chosen,
    busy,
    edit,
  } = useSession()

  switch (panel) {
    case 'brief':
      return <Briefing />
    case 'routine':
      return <RoutineSettings />
    case 'language':
      return languages.map(
        ([code, english, local], i) =>
          i > 0 && (
            <Row
              key={code}
              icon="language"
              chosen={lang === i}
              title={local}
              subtext={english !== local ? english : undefined}
              onPress={() => changeProfile({ lang: i })}
            />
          ),
      )
    case 'buddy':
      return <BuddyList current={who} choose={(i) => changeProfile({ who: i }, true)} />
    case 'stage':
      return <Stages current={level} choose={(i) => changeProfile({ level: i, year: 0 }, true)} />
    case 'moods':
      return <MoodRow all choose={choose} />
    case 'reminder':
      return (
        chosen && (
          <>
            <Txt font="Bold" color={sub}>
              {chosen.name}
            </Txt>
            {[1, 10, 60, 0].map((min, i) => (
              <Row
                key={min}
                title={t(['In 1 minute', 'In 10 minutes', 'In 1 hour', 'Tomorrow morning'][i])}
                icon={i < 3 ? 'clock' : 'sun'}
                tone={i % 3}
                onPress={() => edit(chosen, min)}
              />
            ))}
            {chosen.alarm && (
              <Action
                disabled={busy}
                soft
                text={t('Remove reminder')}
                icon="close"
                onPress={() => edit(chosen, 'remove')}
              />
            )}
          </>
        )
      )
    case 'memory':
      return level >= 5 ? <Memory /> : null
    case 'live':
      return level >= 5 ? <LiveConnection /> : null
    case 'settings':
      return (
        <>
          <BriefRow settings />
          <Row
            title={t('Change companion')}
            subtext={name}
            lead={<Mascot size={52} who={who} still />}
            onPress={() => open('buddy')}
          />
          <Row
            title={t('Change language')}
            subtext={language[2]}
            tone={1}
            icon="language"
            onPress={() => open('language')}
          />
          <Row
            title={t('Change stage')}
            subtext={t(study.routes[level][0])}
            tone={0}
            icon="cap"
            onPress={() => open('stage')}
          />
          <Row
            title={t('Sound on')}
            icon="hear"
            onPress={() => open('sound')}
            end={
              <Txt color={purple} font="Bold">
                {t(prefs.sound ? 'On' : 'Off')}
              </Txt>
            }
          />
          <Row
            title={t('Animations')}
            icon="play"
            onPress={() => update({ paused: !prefs.paused })}
            end={
              <Txt color={purple} font="Bold">
                {t(prefs.paused || reduce ? 'Off' : 'On')}
              </Txt>
            }
          />
          {level >= 5 && (
            <Row
              icon="book"
              title={t('My memory book')}
              subtext={t('Remember on this device') + ' · ' + recall.book.entries.length}
              onPress={() => open('memory')}
            />
          )}
          {level >= 5 && (
            <Row
              title={t(live ? 'Return to offline replies' : 'Live replies')}
              icon="cloud"
              subtext={provider}
              onPress={() => {
                if (live) {
                  clearChat()
                  connect(false)
                  open('')
                } else open('live')
              }}
            />
          )}
          {!!messages.length && (
            <Row
              icon="newChat"
              title={t('Clear conversation')}
              onPress={() =>
                Alert.alert(t('End this chat?'), '', [
                  { text: t('Cancel') },
                  {
                    text: t('Clear conversation'),
                    onPress: () => {
                      clearChat()
                      open('')
                    },
                  },
                ])
              }
            />
          )}
          <Txt size={14} color={sub} center>
            {recall.book.entries.length || recall.book.auto
              ? t('My memory book') + ' · ' + t('Remember on this device')
              : t('Messages disappear when you close the app or change companions.')}
          </Txt>
        </>
      )
    default:
      return null
  }
}
