import React from 'react'
import { View } from 'react-native'
import { Enter, Icon, Tap, Txt, ink, purple, sub, useTheme } from '../ui'
import { AppMarks, marksIn } from './AppMarks'

type Control = { label: string; icon: string; press: () => void; disabled?: boolean }
type Props = {
  title: string
  detail?: string
  symbol: string
  action?: Control
  close?: { label: string; press: () => void }
  quiet?: boolean
  id?: string
}

export function RecoveryNotice({ title, detail, symbol, action, close, quiet, id }: Props) {
  const { mature } = useTheme()
  const brands = marksIn(title)
  return (
    <Enter
      kind="fade"
      style={{
        borderWidth: 1,
        borderColor: quiet ? '#DCD6F3' : '#EAD8BD',
        backgroundColor: quiet ? '#F5F2FF' : '#FFFAF1',
        borderRadius: mature ? 18 : 24,
        padding: 12,
        gap: 8,
      }}
    >
      <View testID={id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: quiet ? '#E8E0FF' : '#FFEAC5',
          }}
        >
          {brands.length === 1 ? (
            <AppMarks names={brands} size={20} />
          ) : (
            <Icon n={symbol} size={20} color={quiet ? purple : '#8C510E'} />
          )}
        </View>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 4, paddingTop: detail ? 0 : 7 }}>
          <Txt font="Bold" color={ink} size={16}>
            {title}
          </Txt>
          {!!detail && (
            <Txt size={14} selectable color={sub} style={{ lineHeight: 20 }}>
              {detail}
            </Txt>
          )}
        </View>
        {close && (
          <Tap
            label={close.label}
            onPress={close.press}
            style={{ width: 44, height: 44, justifyContent: 'center', marginEnd: -6, marginTop: -4 }}
          >
            <Icon n="close" color={sub} size={18} />
          </Tap>
        )}
      </View>
      {action && (
        <Tap
          id={id && id + '-action'}
          disabled={action.disabled}
          onPress={action.press}
          style={{
            minHeight: 44,
            alignSelf: 'flex-start',
            justifyContent: 'center',
            backgroundColor: purple,
            borderRadius: mature ? 14 : 22,
            paddingHorizontal: 16,
            paddingVertical: 8,
            maxWidth: '100%',
          }}
        >
          <Icon n={action.icon} size={17} color="white" />
          <Txt size={14} font="Bold" color="white" style={{ marginStart: 8, flexShrink: 1 }}>
            {action.label}
          </Txt>
        </Tap>
      )}
    </Enter>
  )
}
