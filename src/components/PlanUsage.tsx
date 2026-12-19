import React from 'react'
import { View } from 'react-native'
import { Icon, Txt, purple, ink, useTheme } from '../ui'
import { nextReset, type Usage } from '../services/storeRules'

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
export function PlanUsage({
  usage,
  dark = false,
  compare = false,
}: {
  usage: Usage
  dark?: boolean
  compare?: boolean
}) {
  const { t } = useTheme()
  const active = usage.tier === 'paid'
  const text = dark ? '#FFFAFF' : ink
  const body = dark ? '#D9D0EC' : '#665C79'
  const now = nextReset()
  const month = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (now.getUTCDate() === 1 ? 0 : 1), 1),
  )
  const date = month.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const rows = [
    {
      name: t('Chat credits'),
      icon: 'chat',
      color: dark ? '#C8B2FF' : purple,
      current: usage.remaining,
      limit: usage.daily,
      cadence: active ? t('Daily reset') + ' · ' + time : t('Monthly') + ' · ' + date + ' · ' + time,
      pro: '40',
      period: t('Daily'),
    },
    {
      name: t('Voice'),
      icon: 'mic',
      color: dark ? '#86E3D4' : '#13786F',
      current: usage.voice?.remaining,
      limit: usage.voice?.limit,
      cadence: active ? t('Monthly') + ' · ' + date + ' · ' + time : t('One-time trial'),
      pro: '20 min',
      period: t('Monthly'),
    },
    {
      name: t('Photo') === 'Photo' ? t('Photos') : t('Photo'),
      icon: 'image',
      color: dark ? '#FFB2CB' : '#B43764',
      current: usage.media?.remaining,
      limit: usage.media?.limit,
      cadence: active ? t('Monthly') + ' · ' + date + ' · ' + time : 'Nibloft Pro',
      pro: '60',
      period: t('Monthly'),
    },
  ]
  if (compare)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        {rows.map(({ name, icon, color, pro, period }, index) => (
          <View
            key={icon}
            accessible
            accessibilityLabel={[name, pro, period].join(', ')}
            style={{
              flex: 1,
              paddingHorizontal: 4,
              gap: 3,
              alignItems: 'center',
              borderStartWidth: index ? 1 : 0,
              borderColor: dark ? '#514761' : '#DDD4F3',
            }}
          >
            <Icon n={icon} color={color} size={19} />
            <Txt color={text} font="Bold" size={19} center>
              {pro}
            </Txt>
            <Txt size={13} color={text} center>
              {name}
            </Txt>
            <Txt size={12} color={body} center>
              {period}
            </Txt>
          </View>
        ))}
      </View>
    )
  return (
    <View style={{ gap: 14 }}>
      {rows.map(({ name, icon, color, current, limit, cadence }, i) => {
        const fmt = (n: number) => (i === 1 ? clock(n) : String(n))
        const amount =
          limit === 0 ? 'Pro' : current === undefined || !limit ? '—' : fmt(current) + ' / ' + fmt(limit)
        return (
          <View key={icon} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon n={icon} size={18} color={color} />
              <View style={{ flex: 1 }}>
                <Txt font="Bold" size={15} color={text}>
                  {name}
                </Txt>
                {limit !== 0 && (
                  <Txt size={12} color={body}>
                    {cadence}
                  </Txt>
                )}
              </View>
              <View style={{ alignItems: 'flex-end', maxWidth: '57%' }}>
                <Txt color={color} font="Bold" size={15} style={{ fontVariant: ['tabular-nums'] }}>
                  {amount}
                </Txt>
              </View>
            </View>
            {!!limit && current !== undefined && (
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={name}
                accessibilityValue={{ min: 0, max: limit, now: current }}
                style={{
                  height: 5,
                  borderRadius: 5,
                  backgroundColor: dark ? '#544965' : '#E2DAF4',
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${(current / limit) * 100}%`,
                    height: 5,
                    borderRadius: 5,
                    backgroundColor: color,
                  }}
                />
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}
