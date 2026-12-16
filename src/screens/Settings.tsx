import { MessageAlerts } from '../components/MessageAlerts'
import { ConnectedApps } from '../components/ConnectedApps'
import { ReviewCallNote } from '../components/CallNotes'
import { CallSetup } from '../components/VoiceCall'
import React from 'react'
import { ChatTools, PermissionRequest, ComposeReminder } from '../components/ChatTools'
import { Review } from '../components/AgentCard'
import { Planner } from './Planner'
import { Games } from './Games'
import { Playground } from './Playground'
import { Study } from './Study'
import { Alert } from '../services/dialogs'
import { View, useWindowDimensions } from 'react-native'
import { BuddyList, MoodRow, Stages } from '../components/Choices'
import { languages, study } from '../data/catalog'
import { LiveConnection } from '../components/LiveConnection'
import { Briefing, RoutineSettings, BriefRow } from '../components/Briefing'
import { MemoryStorage } from '../components/MemoryStorage'
import { Memory } from '../components/Memory'
import { Action, Mascot, Row, Txt, purple, sub } from '../ui'

import { useSession } from '../hooks/useSession'
export function Settings() {
  const {
    prefs,
    restricted,
    draftNote,
    inCall,
    request,
    notes,
    setNotes,
    playing,
    words,
    resolveTool,
    review,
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
    messages,
    liveEnabled,
    clearChat,
    recall,
    choose,
    chosen,
    busy,
    edit,
  } = useSession()

  const { height } = useWindowDimensions()
  switch (panel) {
    case 'callStart':
      return <CallSetup />
    case 'callNote':
      return draftNote && recall.ready ? <ReviewCallNote item={draftNote} /> : null
    case 'tools':
      return <ChatTools />
    case 'review':
      return level >= 5 && request?.type === 'plan' ? <Review plan={request} /> : null
    case 'alerts':
      return level >= 5 && !restricted ? (
        <MessageAlerts tool={request?.type === 'tool' && request.key === 'alerts' ? request : undefined} />
      ) : null
    case 'connected':
      return level >= 5 && !restricted ? (
        <ConnectedApps tool={request?.type === 'tool' ? request : undefined} />
      ) : null
    case 'request':
      return request?.type === 'tool' ? <PermissionRequest tool={request} /> : null
    case 'compose':
      return level >= 5 ? <ComposeReminder /> : null
    case 'day':
      return <Planner />
    case 'study':
      return (
        <Study
          prefs={prefs}
          update={update}
          notes={notes}
          writeNote={(id, value) => setNotes((prev) => ({ ...prev, [id]: value }))}
        />
      )
    case 'play':
      return <Games />
    case 'game':
      return (
        <View
          style={{
            height: Math.max(320, height * (inCall ? 0.57 : 0.7)),
            overflow: 'hidden',
            borderRadius: 24,
          }}
        >
          <Playground who={playing ?? who} copy={words} exit={() => open('play')} />
        </View>
      )
    case 'brief':
      return <Briefing />
    case 'routine':
      return request?.type === 'tool' ? (
        <RoutineSettings
          schedule={request.schedule}
          initialMinute={request.minute}
          checkIn={request.afternoon}
          onApplied={() => resolveTool(request, 'saved')}
        />
      ) : (
        <RoutineSettings />
      )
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
          {level >= 5 && <MemoryStorage />}
          <BriefRow settings />
          {level >= 5 && !restricted && (
            <Row
              title={t('Important messages')}
              subtext="Gmail · Slack"
              icon="bell"
              tone={1}
              onPress={() => open('alerts')}
            />
          )}
          {level >= 5 && !restricted && (
            <Row
              title={t('Connected apps')}
              subtext="Google Calendar · Google Tasks · Slack"
              icon="cloud"
              onPress={() => open('connected')}
            />
          )}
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
          {level >= 5 && <Row icon="book" title={t('My memory book')} onPress={() => open('memory')} />}
          {level >= 5 && (
            <Row
              title={t(liveEnabled ? 'Return to offline replies' : 'Live replies')}
              icon="cloud"
              subtext={language[1]}
              onPress={() => {
                review({ type: 'tool', key: 'live' })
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
        </>
      )
    default:
      return null
  }
}
