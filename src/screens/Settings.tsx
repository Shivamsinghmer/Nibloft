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
import { SettingsHome, PreferencesPanel, PrivacyPanel } from './SettingsHome'
import { FlatList, View, useWindowDimensions } from 'react-native'
import { BuddyList, MoodRow, Stages } from '../components/Choices'
import { languageChoices } from '../data/catalog'
import { LiveConnection } from '../components/LiveConnection'
import { Briefing, RoutineSettings } from '../components/Briefing'
import { CloudMemory } from '../components/CloudMemory'
import { MemoryStorage } from '../components/MemoryStorage'
import { Memory } from '../components/Memory'
import { scrolling } from '../components/Motion'
import { Action, Row, Txt, sub } from '../ui'

import { useSession } from '../hooks/useSession'
// Catalog index zero is automatic detection, not a selectable language.
export function Settings() {
  const {
    prefs,
    screen,
    live,
    restricted,
    pro,
    draftNote,
    inCall,
    request,
    playing,
    words,
    resolveTool,
    panel,
    lang,
    level,
    who,
    update,
    open,
    changeProfile,
    t,
    recall,
    choose,
    chosen,
  } = useSession()

  const { height } = useWindowDimensions()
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
      return (
        <FlatList
          decelerationRate={scrolling.decelerationRate}
          keyboardShouldPersistTaps="handled"
          data={languageChoices}
          keyExtractor={(item) => item.row[0]}
          extraData={lang}
          initialNumToRender={Math.ceil(height / 78)}
          maxToRenderPerBatch={6}
          windowSize={5}
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
          renderItem={({
            item: {
              row: [, english, local],
              slot,
            },
          }) => (
            <Row
              icon="language"
              chosen={lang === slot}
              title={local}
              subtext={english !== local ? english : undefined}
              onPress={() => changeProfile({ lang: slot })}
            />
          )}
        />
      )
    case 'buddy':
      return (
        <BuddyList
          bonus={level >= 5 && !restricted ? pro : undefined}
          current={prefs.dash ? 4 : prefs.lumi ? 3 : who}
          choose={(i) =>
            i >= 3 && !pro
              ? open('settings')
              : changeProfile({ who: i === 4 ? 0 : i === 3 ? 2 : i, lumi: i === 3, dash: i === 4 }, true)
          }
        />
      )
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
      return <SettingsHome />
    case 'preferences':
      return <PreferencesPanel />
    case 'privacy':
      return <PrivacyPanel />
    default:
      return null
  }
}
