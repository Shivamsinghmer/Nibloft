import { scrolling } from '../components/Motion'
import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View, Image } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSession } from '../hooks/useSession'
import { Action, Mascot, Row, SettingGroup, Txt, rooms, styles as s, sub, useTheme } from '../ui'
import { Progress } from '../components/StageControls'
import { Horizon } from '../components/Horizon'
import { accountFor, googleKeys } from '../services/accounts'
import { study } from '../data/catalog'
import copy from '../data/activity-copy.json'

export function Setup() {
  const { prefs, who, t, name, lang, level, update, open, panel, restricted, briefing, locale, recall } =
    useSession()
  const { mature } = useTheme()
  const pad = useSafeAreaInsets()
  const eligible = level >= 5 && !restricted
  const [apps, setApps] = useState<string>()
  const [saved, setSaved] = useState(false)
  const { locations, labels } = recall.storage
  const [, , , cloud, device] = labels
  const time = new Date(briefing.now)
  time.setHours(0, briefing.start, 0, 0)
  useEffect(() => {
    if (panel || !eligible) return
    let alive = true
    Promise.all([...googleKeys, 'slack' as const].map(accountFor))
      .then((values) => {
        if (!alive) return
        const n = values.slice(0, 4).reduce((a, x, i) => a + (x ? (i === 3 ? 4 : 1) : 0), 0)
        setApps('Google · ' + n + '/7    Slack · ' + t(values[4] ? 'On' : 'Off'))
      })
      .catch(() => {
        if (alive) setApps(undefined)
      })
    AsyncStorage.getItem(['nibloft.note.v1', level, lang, who].join('.'))
      .then((note) => {
        if (alive) setSaved(!!note)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [panel, level, lang, who, eligible])
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: pad.top + 8, backgroundColor: '#282246', overflow: 'hidden' }}>
        {mature ? (
          <Horizon who={who} shaded />
        ) : (
          <View style={StyleSheet.absoluteFill}>
            <Image style={{ width: '100%', height: '100%', opacity: 0.52 }} source={rooms[who]} />
          </View>
        )}
        <View style={[s.wrap, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 }]}>
          <View style={{ flex: 1, gap: 8 }}>
            <Txt color="#FFF3D8" size={14} font="Bold">
              {t(study.routes[level][0])} · {name}
            </Txt>
            <Txt color="white" size={27} font="Round">
              {copy[lang - 1][0]}
            </Txt>
          </View>
          <Mascot who={who} size={eligible ? 104 : 126} motion={1} />
        </View>
      </View>
      <ScrollView {...scrolling} contentContainerStyle={[s.wrap, { paddingVertical: 20, gap: 15 }]}>
        <Progress count={3} total={3} />
        <Txt color={sub} size={15}>
          {t('You can change this later.')}
        </Txt>
        {!eligible && (
          <Row
            title={t('Voice')}
            icon={prefs.sound ? 'hear' : 'mute'}
            checked={prefs.sound}
            onPress={() => open('sound')}
            end={<Txt font="Bold">{t(prefs.sound ? 'On' : 'Off')}</Txt>}
          />
        )}
        <SettingGroup>
          {eligible && (
            <Row
              title={t('Connected apps')}
              subtext={apps || 'Google · Slack'}
              onPress={() => open('connected')}
            />
          )}
          <Row
            title={briefing.labels[0]}
            tone={0}
            icon="sunrise"
            subtext={
              prefs.routine && !briefing.blocked
                ? time.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
                : t('Off')
            }
            onPress={() => open('routine')}
          />
        </SettingGroup>
        {eligible ? (
          <SettingGroup>
            <Row
              title={labels[0]}
              icon="cloud"
              subtext={
                recall.cloud.blocked
                  ? t('Try again')
                  : !recall.ready
                    ? t('Connecting')
                    : locations.chat === locations.calls
                      ? locations.chat
                        ? cloud
                        : device
                      : labels[1] +
                        ' · ' +
                        (locations.chat ? cloud : device) +
                        '\n' +
                        labels[2] +
                        ' · ' +
                        (locations.calls ? cloud : device)
              }
              onPress={() => open('storage')}
            />
            <Row
              title={t('My memory book')}
              icon="book"
              tone={1}
              subtext={saved ? t('Your notes') + ' · ' + device : t('What would you like to remember?')}
              onPress={() => open('memory')}
            />
          </SettingGroup>
        ) : (
          <Txt size={14} color={sub}>
            {t('Your tasks stay on this device.')}
          </Txt>
        )}
      </ScrollView>
      <View style={[s.wrap, { paddingTop: 8, paddingBottom: Math.max(16, pad.bottom + 8) }]}>
        <Action text={t('Let’s go')} icon="arrow" onPress={() => update({ setup: undefined })} />
      </View>
    </View>
  )
}
