import { View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { Icon, Tap, Txt, ink, purple, sub, line, styles as s } from '../ui'

export function MemoryStorage() {
  const { recall, open, t, waiting } = useSession()
  const { storage, cloud } = recall
  const [heading, chat, calls, remote, device] = storage.labels
  if (!recall.ready && !cloud.blocked) return null
  if (!cloud.connected && !cloud.blocked)
    return (
      <Tap onPress={() => open('memory')} style={[s.card, { gap: 10 }]}>
        <Icon n="cloud" size={22} color={purple} />
        <Txt font="Bold" style={{ flex: 1, marginHorizontal: 12 }}>
          {heading}
        </Txt>
        <Icon n="next" color={purple} />
      </Tap>
    )
  return (
    <View style={[s.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 11,
          backgroundColor: '#F3EFFF',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
        }}
      >
        <Icon n="cloud" size={20} color={purple} />
        <Txt size={15} font="Bold" color={purple} style={{ flexShrink: 1 }}>
          {heading}
        </Txt>
      </View>
      {(['chat', 'calls'] as const).map((kind, index) => {
        const checked = storage.locations[kind]
        const label = index ? calls : chat
        const status = cloud.blocked ? t('Try again') : checked ? remote : device
        return (
          <Tap
            key={kind}
            id={'cloud-' + kind}
            checked={checked}
            disabled={storage.saving || waiting}
            label={[heading, label, status].join(', ')}
            onPress={() =>
              cloud.connected ? void storage.toggle(kind) : cloud.blocked ? cloud.retry() : open('memory')
            }
            style={{
              justifyContent: 'center',
              paddingHorizontal: 16,
              paddingVertical: 14,
              minHeight: 58,
              borderTopWidth: index ? 1 : 0,
              borderTopColor: line,
            }}
          >
            <View
              style={{
                height: 24,
                width: 24,
                borderRadius: 7,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: checked ? purple : '#A79DBE',
                backgroundColor: checked ? purple : 'white',
              }}
            >
              {checked && <Icon n="check" size={17} color="white" />}
            </View>
            <Txt style={{ flex: 1, marginHorizontal: 12 }} size={16} font="Bold" color={ink}>
              {label}
            </Txt>
            <Txt style={{ maxWidth: '37%' }} color={checked ? purple : sub} size={14}>
              {status}
            </Txt>
          </Tap>
        )
      })}
    </View>
  )
}
