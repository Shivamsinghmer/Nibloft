import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Icon, purple, Tap, Txt, useTheme } from '../ui'

export function ActivityStatus({
  state,
}: {
  state: { ready: boolean; saving: boolean; failed: boolean; retry: () => void }
}) {
  const { t } = useTheme()
  if (state.failed)
    return (
      <Tap onPress={state.retry} style={{ padding: 14, borderRadius: 16, backgroundColor: '#FFEAF0' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt accessibilityLiveRegion="polite" size={14} color="#962345">
            {t(state.ready ? 'Could not save changes.' : 'Couldn’t connect. Try again.')}
          </Txt>
          <Txt font="Bold" color="#962345">
            {t('Try again')}
          </Txt>
        </View>
        <Icon n="refresh" color="#962345" />
      </Tap>
    )
  return !state.ready ? <ActivityIndicator color={purple} /> : null
}
