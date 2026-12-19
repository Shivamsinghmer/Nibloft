import React, { useContext } from 'react'
import { AppState, Image, StyleSheet, Switch, View } from 'react-native'
import { Alert } from '../services/dialogs'
import { useSession } from '../hooks/useSession'
import { Icon, Mascot, Row, SettingGroup, Tap, Txt, purple, rooms, sub, useTheme } from '../ui'
import { homeRooms } from '../model'
import { BriefRow } from '../components/Briefing'
import { RecoveryNotice } from '../components/RecoveryNotice'
import { MemoryStorage } from '../components/MemoryStorage'
import { StartOver } from '../components/ResetBoundary'
import { StudentAccount } from '../components/StudentAccount'
import { study } from '../data/catalog'
import copy from '../data/activity-copy.json'
import studioCopy from '../data/studio-copy.json'
import resetCopy from '../data/reset-copy.json'

export function SettingsHome() {
  const {
    prefs,
    who,
    lang,
    language,
    name,
    t,
    level,
    open,
    restricted,
    inCall,
    waiting,
    work,
    busy,
    recall,
    briefing,
    stop,
  } = useSession()
  const { mature } = useTheme()
  const startOver = useContext(StartOver)
  const eligible = level >= 5 && !restricted
  const [start, warning, erase] = resetCopy[lang - 1] ?? resetCopy[0]
  const blocked =
    !!work || busy || waiting || briefing.saving || recall.storage.saving || (eligible && recall.cloud.busy)
  function confirm() {
    if (inCall || blocked) return
    stop()
    Alert.alert(start, warning, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: erase,
        style: 'destructive',
        onPress: () => {
          if (AppState.currentState === 'active') startOver(lang)
        },
      },
    ])
  }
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
            gap: 12,
            backgroundColor: '#262343',
          }}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              fadeDuration={0}
              source={
                rooms[
                  prefs.dash
                    ? (prefs.dashRoom ?? 5)
                    : prefs.lumi
                      ? (prefs.lumiRoom ?? 3)
                      : homeRooms(prefs.homeRooms)[who]
                ]
              }
              style={{ width: '100%', height: '100%', opacity: 0.56 }}
            />
          </View>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#19153455' }]} pointerEvents="none" />
          {/* The small profile tile doesn't need a second live GL surface. */}
          <Mascot who={who} size={mature ? 76 : 94} still />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt font="Round" size={23} color="white">
              {name}
            </Txt>
            <Txt size={14} color="white">
              {t('Change companion')}
            </Txt>
          </View>
          <Icon n="next" color="white" size={21} />
        </View>
      </Tap>
      <StudentAccount disabled={blocked} />
      <SettingGroup>
        <Row
          icon="sliders"
          title={t('Preferences')}
          subtext={t(study.routes[level][0]) + ' · ' + language[2]}
          onPress={() => open('preferences')}
        />
        <Row
          icon="book"
          tone={1}
          title={eligible ? t('Memory & privacy') : t('Chat')}
          subtext={eligible ? t('Chat') + ' · ' + t('Voice') : undefined}
          onPress={() => open('privacy')}
        />
      </SettingGroup>
      <SettingGroup>
        <BriefRow settings />
        {eligible && (
          <Row
            icon="cloud"
            title={t('Connected apps')}
            subtext="Google · Slack"
            onPress={() => open('connected')}
          />
        )}
        {eligible && (
          <Row
            icon="bell"
            tone={1}
            title={t('Important messages')}
            subtext="Gmail · Slack"
            onPress={() => open('alerts')}
          />
        )}
      </SettingGroup>
      {!inCall && (
        <Tap
          id="start-over"
          label={start}
          disabled={blocked}
          onPress={confirm}
          style={{ minHeight: 50, justifyContent: 'center', borderRadius: 16, backgroundColor: '#FFEDF1' }}
        >
          <Icon n="refresh" color="#A32648" size={19} />
          <Txt style={{ marginStart: 8, flexShrink: 1 }} size={16} font="Bold" color="#A32648">
            {start}
          </Txt>
        </Tap>
      )}
      {blocked && !inCall && (
        <Txt color={sub} size={13} center>
          {t('Still working…')}
        </Txt>
      )}
    </>
  )
}

export function PreferencesPanel() {
  const {
    open,
    t,
    prefs,
    reduce,
    level,
    language,
    restricted,
    inCall,
    review,
    liveEnabled,
    update,
    go,
    lang,
  } = useSession()
  const [studioLabel, studioNotice] = studioCopy[lang - 1] ?? studioCopy[0]
  const toggle = (value: boolean) => (
    <Switch
      accessible={false}
      pointerEvents="none"
      value={value}
      thumbColor="white"
      trackColor={{ true: purple }}
    />
  )
  return (
    <>
      <SettingGroup>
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
          end={toggle(prefs.sound)}
        />
        {level >= 5 && !restricted && liveEnabled && (
          <Row
            title={studioLabel}
            icon="audio"
            checked={!!prefs.studio}
            disabled={inCall}
            subtext={prefs.studio ? 'Fish Audio · ' + t('On') : t('Read aloud') + ' · ' + t('Voice')}
            onPress={() => {
              if (prefs.studio) return update({ studio: false })
              Alert.alert(studioLabel, studioNotice, [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Continue'), onPress: () => update({ studio: true }) },
              ])
            }}
            end={toggle(!!prefs.studio)}
          />
        )}
        <Row
          title={t('Animations')}
          icon="play"
          checked={!prefs.paused && !reduce}
          disabled={reduce}
          onPress={() => update({ paused: !prefs.paused })}
          end={toggle(!prefs.paused && !reduce)}
        />
        {level >= 5 && !restricted && (
          <Row
            title={t('Live replies')}
            icon="audio"
            subtext={t(liveEnabled ? 'On' : 'Off') + ' · ' + language[1]}
            onPress={() => review({ type: 'tool', key: 'live' })}
          />
        )}
      </SettingGroup>
      {!inCall && !restricted && (
        <Row
          title={copy[lang - 1][0]}
          icon="sliders"
          subtext={[t('My day'), t('Connected apps')].slice(0, level >= 5 ? 2 : 1).join(' · ')}
          onPress={() => {
            update({ setup: true })
            go('home')
          }}
        />
      )}
    </>
  )
}

export function PrivacyPanel() {
  const { t, level, restricted, open, recall, messages, missedTurn, draft, clearChat, inCall } = useSession()
  const eligible = level >= 5 && !restricted
  return (
    <>
      {eligible && (
        <SettingGroup>
          <Row title={t('My memory book')} icon="book" tone={1} onPress={() => open('memory')} />
          <Row
            title={recall.cloud.connected ? recall.storage.labels[5] : recall.storage.labels[0]}
            icon="cloud"
            subtext={recall.cloud.connected ? recall.storage.labels[3] : recall.storage.labels[4]}
            onPress={() => open('storage')}
          />
        </SettingGroup>
      )}
      {eligible &&
        (recall.cloud.blocked ? (
          <RecoveryNotice
            title={recall.storage.labels[0]}
            symbol="cloud"
            detail={t('Couldn’t connect. Try again.')}
            action={{
              icon: 'refresh',
              label: t('Try again'),
              disabled: recall.cloud.busy,
              press: recall.cloud.retry,
            }}
          />
        ) : (
          recall.cloud.connected && <MemoryStorage />
        ))}
      <Txt color={sub} size={14} style={{ paddingHorizontal: 6, lineHeight: 21 }}>
        {t('Messages disappear when you close the app or change companions.')}
      </Txt>
      <Row
        icon="newChat"
        title={t('Clear conversation')}
        disabled={inCall || (!messages.length && !draft && !missedTurn)}
        onPress={() =>
          Alert.alert(t('End this chat?'), '', [
            { text: t('Cancel'), style: 'cancel' },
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
    </>
  )
}
