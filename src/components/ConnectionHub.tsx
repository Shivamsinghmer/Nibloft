import React, { useRef, useState, useEffect } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import { googleKeys } from '../services/accounts'
import { apps, blank, type Account, type AppKey, type Draft } from '../services/connected'
import { formats, formatKeys } from '../services/workspace'
import { Action, Icon, Row, SettingGroup, Tap, Txt, line, purple, sub, useTheme } from '../ui'
import { AppMark, googleApps } from './AppMarks'
import { BriefRow } from './Briefing'

type Props = {
  setup?: boolean
  accounts: Partial<Record<AppKey, Account | null>>
  labels: string[]
  count: number
  complete: boolean
  busy: boolean
  inCall: boolean
  live: boolean
  expanded: boolean
  expand: (value: boolean) => void
  connectionLabel: (key: AppKey, grouped?: boolean) => string
  manage: (key: AppKey, upgrade?: boolean) => void
  select: (draft: Draft) => void
  plan: () => void
  alerts: () => void
}
// Animate only this list. LayoutAnimation would also move any open call or approval.
function Services({
  open,
  summary,
  children,
}: {
  open: boolean
  summary: React.ReactNode
  children: React.ReactNode
}) {
  const { still } = useTheme()
  const [short, measureShort] = useState(0)
  const [full, measureFull] = useState(0)
  const reveal = useRef(new Animated.Value(open ? 1 : 0)).current
  useEffect(() => {
    if (still) {
      reveal.setValue(open ? 1 : 0)
      return
    }
    const anim = Animated.timing(reveal, {
      toValue: open ? 1 : 0,
      duration: 240,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    })
    anim.start()
    return () => anim.stop()
  }, [open, still, reveal])
  const ready = short > 0 && full > 0
  return (
    <Animated.View
      style={{
        overflow: 'hidden',
        height: ready ? reveal.interpolate({ inputRange: [0, 1], outputRange: [short, full] }) : undefined,
      }}
    >
      <Animated.View
        style={[ready || open ? styles.layer : null, { opacity: Animated.subtract(1, reveal) }]}
        pointerEvents={open ? 'none' : 'auto'}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
        onLayout={(e) => measureShort(e.nativeEvent.layout.height)}
      >
        {summary}
      </Animated.View>
      <Animated.View
        style={[ready || !open ? styles.layer : null, { opacity: reveal, gap: 4 }]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        onLayout={(e) => measureFull(e.nativeEvent.layout.height)}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}
export function ConnectionHub({
  accounts,
  labels,
  count,
  complete,
  busy,
  inCall,
  live,
  setup,
  expanded,
  expand,
  connectionLabel,
  manage,
  select,
  plan,
  alerts,
}: Props) {
  const { t } = useTheme()
  const services = googleApps.map((service) => {
    const format = formatKeys.find((k) => k === service)
    const key = googleKeys.find((k) => k === service) || 'drive'
    return {
      service,
      key,
      label: format ? formats[format].name : apps[key],
      choose: () => select(format ? { ...blank('drive'), lookup: { format } } : blank(key)),
    }
  })
  const primary = googleKeys.find((k) => accounts[k])
  const loading = busy && !Object.keys(accounts).length
  return (
    <>
      {live && !setup && <Action text={t('Plan with my apps')} icon="spark" onPress={plan} disabled={busy} />}
      <View style={styles.explain}>
        <Icon n="key" size={19} color={purple} />
        <Txt color={sub} size={14} style={{ flexShrink: 1 }}>
          {t('Review before sending')}
        </Txt>
      </View>
      <View style={styles.provider}>
        <Tap
          id="google-group"
          expanded={expanded}
          label={'Google · ' + labels.join(' · ') + ' ' + count + ' / ' + services.length}
          onPress={() => expand(!expanded)}
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <AppMark name="google" size={28} />
          <View style={{ flex: 1, gap: 3, marginHorizontal: 10 }}>
            <Txt font="Bold" size={19}>
              Google
            </Txt>
            {!!labels.length && (
              <Txt size={13} color={sub}>
                {labels.join(' · ')}
              </Txt>
            )}
          </View>
          {!loading && (
            <View style={[styles.count, complete && { backgroundColor: '#E0F6EB' }]}>
              <Txt font="Bold" size={13} color={complete ? '#086553' : purple}>
                {count} / {services.length}
              </Txt>
            </View>
          )}
          <Icon n={expanded ? 'down' : 'next'} size={18} color={purple} />
        </Tap>
        <Services
          open={expanded}
          summary={
            <Tap
              label={'Google · ' + services.map((v) => v.label).join(', ')}
              onPress={() => expand(true)}
              style={styles.strip}
            >
              <View style={styles.logos}>
                {services.map(({ service }) => (
                  <AppMark key={service} name={service} size={21} />
                ))}
              </View>
            </Tap>
          }
        >
          {services.map(({ key, label, service, choose }) => (
            <Tap
              key={service}
              id={'service-' + service}
              disabled={busy}
              onPress={
                setup
                  ? () => {
                      if (!complete) manage('gmail', true)
                      else expand(false)
                    }
                  : choose
              }
              style={styles.service}
            >
              <AppMark name={service} size={22} />
              <View style={{ flex: 1, gap: 3, marginHorizontal: 12 }}>
                <Txt size={15} font="Bold">
                  {label}
                </Txt>
                {!loading && (
                  <Txt size={13} color={accounts[key] ? '#126A56' : purple}>
                    {connectionLabel(key, true)}
                  </Txt>
                )}
              </View>
              {!setup && <Icon n="next" color={sub} size={17} />}
            </Tap>
          ))}
          {primary && (
            <Tap disabled={busy} onPress={() => manage(primary)} style={styles.service}>
              <Icon n="delete" size={18} color="#9E2D49" />
              <Txt size={14} color="#9E2D49" style={{ flexShrink: 1, marginStart: 8 }} font="Bold">
                {t('Remove from device')} · Google
              </Txt>
            </Tap>
          )}
        </Services>
        {!complete &&
          !busy &&
          (inCall ? (
            <Txt color={sub}>{t('Connect after the call')}</Txt>
          ) : (
            <Action soft={live} text={t('Connect') + ' · Google'} onPress={() => manage('gmail', true)} />
          ))}
      </View>
      <SettingGroup>
        <Row
          title="Slack"
          end={
            setup ? (
              <Txt color={purple} font="Bold" style={{ maxWidth: '43%' }}>
                {accounts.slack?.twoWay ? t('Remove from device') : t('Connect')}
              </Txt>
            ) : undefined
          }
          disabled={busy}
          lead={<AppMark name="slack" size={26} />}
          subtext={loading ? undefined : connectionLabel('slack')}
          onPress={() => (setup ? manage('slack', !accounts.slack?.twoWay) : select(blank('slack')))}
        />
      </SettingGroup>
      {!setup && (
        <SettingGroup>
          <Row
            title={t('Important messages')}
            subtext="Gmail · Slack"
            icon="bell"
            tone={1}
            onPress={alerts}
          />
          <BriefRow settings />
        </SettingGroup>
      )}
    </>
  )
}
const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, start: 0, end: 0 },
  explain: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 6 },
  provider: {
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: 'white',
    gap: 12,
  },
  count: {
    borderRadius: 14,
    backgroundColor: '#F0EDFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginEnd: 6,
  },
  strip: {
    borderRadius: 16,
    backgroundColor: '#F6F5FC',
    padding: 9,
    minHeight: 50,
    justifyContent: 'center',
  },
  logos: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 6,
  },
  service: {
    minHeight: 52,
    paddingVertical: 10,
    borderTopColor: line,
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
})
