import { MessageAlerts } from '../components/MessageAlerts'
import { ConnectedApps } from '../components/ConnectedApps'
import { ReviewCallNote } from '../components/CallNotes'
import { CallSetup } from '../components/VoiceCall'
import React from 'react'
import { ChatTools, PermissionRequest, ComposeReminder } from '../components/ChatTools'
import { Review } from '../components/AgentCard'
import { ReminderPicker } from '../components/ReminderPicker'
import { Planner } from './Planner'
import { Pairs } from './Pairs'
import { Games } from './Games'
import { Playground } from './Playground'
import { Study } from './Study'
import { Alert } from '../services/dialogs'
import { Image, StyleSheet, Switch, View, useWindowDimensions } from 'react-native'
import { BuddyList, MoodRow, Stages } from '../components/Choices'
import { languages, study } from '../data/catalog'
import { LiveConnection } from '../components/LiveConnection'
import { Briefing, RoutineSettings, BriefRow } from '../components/Briefing'
import copy from '../data/activity-copy.json'
import { CloudMemory } from '../components/CloudMemory'
import { MemoryStorage } from '../components/MemoryStorage'
import { Memory } from '../components/Memory'
import { Horizon } from '../components/Horizon'
import { Action, Icon, Mascot, Row, SettingGroup, Tap, Txt, purple, sub, rooms, useTheme } from '../ui'

import { useSession } from '../hooks/useSession'
export function Settings() {
  const {
    prefs,
    screen,
    live,
    go,
    restricted,
    draftNote,
    inCall,
    request,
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
  } = useSession()

  const { height } = useWindowDimensions()
  const { mature } = useTheme()
  const setup = !!prefs.setup && screen === 'home'
  switch (panel) {
    case 'storage':
      return level >= 5 && !restricted ? (
        <>
          {recall.cloud.connected ? <MemoryStorage /> : <Txt color={sub}>{t('Remember on this device')}</Txt>}
          <CloudMemory />
          <Action
            text={t('Done')}
            disabled={recall.cloud.busy || recall.storage.saving}
            icon="check"
            onPress={() => open('')}
          />
        </>
      ) : null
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
      if (setup && level >= 5 && !restricted)
        return live ? (
          <>
            <ConnectedApps setup />
            <Action text={t('Done')} onPress={() => open('')} />
          </>
        ) : (
          <LiveConnection setup />
        )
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
      return <Study prefs={prefs} update={update} />
    case 'play':
      return <Games />
    case 'pairs':
      return (
        <View
          style={{
            height: Math.max(320, height * (inCall ? 0.55 : 0.7)),
            borderRadius: 22,
            overflow: 'hidden',
          }}
        >
          <Pairs embedded />
        </View>
      )
    case 'game':
      return (
        <View
          style={{
            height: Math.max(320, height * (inCall ? 0.57 : 0.7)),
            overflow: 'hidden',
            borderRadius: 24,
          }}
        >
          <Playground embedded who={playing ?? who} copy={words} exit={() => open('play')} />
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
      return chosen && <ReminderPicker key={chosen.id} task={chosen} />
    case 'memory':
      return level >= 5 && !restricted ? <Memory setup={setup} /> : null
    case 'live':
      return level >= 5 ? <LiveConnection /> : null
    case 'settings':
      return (
        <>
          <Tap
            label={t('Change companion') + ' · ' + name}
            onPress={() => open('buddy')}
            style={{ borderRadius: mature ? 20 : 26, overflow: 'hidden' }}
          >
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 14,
                paddingVertical: 8,
                gap: 10,
                backgroundColor: '#262343',
              }}
            >
              {mature ? (
                <Horizon who={who} />
              ) : (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Image source={rooms[who]} style={{ width: '100%', height: '100%', opacity: 0.6 }} />
                </View>
              )}
              <View
                style={[StyleSheet.absoluteFill, { backgroundColor: '#19153445' }]}
                pointerEvents="none"
              />
              <Mascot who={who} size={mature ? 80 : 100} still={prefs.paused} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt font="Round" size={24} color="white">
                  {name}
                </Txt>
                <Txt size={14} font="Bold" color="white">
                  {t('Change companion')}
                </Txt>
              </View>
              <Icon n="next" color="white" size={21} />
            </View>
          </Tap>
          <SettingGroup>
            {!inCall && !restricted && (
              <Row
                icon="sliders"
                title={copy[lang - 1][0]}
                onPress={() => {
                  update({ setup: true })
                  go('home')
                }}
              />
            )}
            <Row
              title={t('Change stage')}
              subtext={t(study.routes[level][0])}
              tone={0}
              icon="cap"
              onPress={() => open('stage')}
            />
            <Row
              title={t('Change language')}
              subtext={language[2]}
              tone={1}
              icon="language"
              onPress={() => open('language')}
            />
          </SettingGroup>
          <SettingGroup>
            <Row
              title={t('Voice')}
              icon={prefs.sound ? 'hear' : 'mute'}
              checked={prefs.sound}
              onPress={() => open('sound')}
              end={
                <Switch
                  accessible={false}
                  pointerEvents="none"
                  value={prefs.sound}
                  thumbColor="white"
                  trackColor={{ true: purple }}
                />
              }
            />
            <Row
              title={t('Animations')}
              icon="play"
              checked={!prefs.paused && !reduce}
              disabled={reduce}
              onPress={() => update({ paused: !prefs.paused })}
              end={
                <Switch
                  accessible={false}
                  pointerEvents="none"
                  value={!prefs.paused && !reduce}
                  thumbColor="white"
                  trackColor={{ true: purple }}
                />
              }
            />
          </SettingGroup>
          <SettingGroup>
            {level >= 5 && !restricted && (
              <Row
                title={t('Connected apps')}
                subtext="Google · Slack"
                icon="cloud"
                onPress={() => open('connected')}
              />
            )}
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
          </SettingGroup>
          {level >= 5 && <MemoryStorage />}
          {level >= 5 && (
            <SettingGroup>
              <Row icon="book" title={t('My memory book')} onPress={() => open('memory')} />
              <Row
                title={t(liveEnabled ? 'Return to offline replies' : 'Live replies')}
                icon="cloud"
                subtext={language[1]}
                onPress={() => {
                  review({ type: 'tool', key: 'live' })
                }}
              />
            </SettingGroup>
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
                    style: 'destructive',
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
