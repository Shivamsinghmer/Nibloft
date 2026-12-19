import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { AgentReview } from '../services/agentProgress'
import { apps } from '../services/connected'
import { formats } from '../services/workspace'
import { Icon, Tap, Txt, ink, purple, sub, useTheme } from '../ui'
import { AppMark } from './AppMarks'

// The plan lives inside the decision that needs it. It never authorizes later steps.
export function AgentPlan({ review }: { review: AgentReview }) {
  const { t } = useTheme()
  const { index, steps } = review
  const [open, toggle] = useState(index === 0)
  if (steps.length < 2) return null
  return (
    <View style={s.card} testID="agent-plan-overview">
      <Tap expanded={open} onPress={() => toggle(!open)} style={{ minHeight: 46, justifyContent: 'center' }}>
        <Icon n="list" size={17} color={purple} />
        <Txt size={14} font="Bold" style={{ flex: 1, marginHorizontal: 9 }}>
          {t('Plan with my apps')}
        </Txt>
        <Txt size={13} font="Bold" color={purple} style={{ marginEnd: 8 }}>
          {index + 1} / {steps.length}
        </Txt>
        <Icon n={open ? 'down' : 'next'} size={15} color={sub} />
      </Tap>
      {open && (
        <View style={{ paddingBottom: 9 }}>
          {steps.map(({ source, label }, i) => {
            const done = i < index,
              current = i === index
            const name =
              source === 'docs' || source === 'sheets' || source === 'slides'
                ? formats[source].name
                : apps[source]
            return (
              <View key={i} style={[s.step, current && s.current]}>
                <View
                  style={[s.number, { backgroundColor: done ? '#DCF6EC' : current ? purple : '#E7E5F0' }]}
                >
                  {done ? (
                    <Icon n="check" size={14} color="#077054" />
                  ) : (
                    <Txt size={12} font="Bold" color={current ? 'white' : sub}>
                      {i + 1}
                    </Txt>
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt size={14} font="Bold" color={current ? ink : sub}>
                    {t(label)}
                  </Txt>
                  <Txt size={12} color={sub}>
                    {name}
                  </Txt>
                </View>
                <AppMark name={source} size={17} />
              </View>
            )
          })}
        </View>
      )}
    </View>
  )
}
const s = StyleSheet.create({
  card: {
    backgroundColor: '#F5F4FA',
    borderWidth: 1,
    borderColor: '#E7E4F1',
    borderRadius: 17,
    paddingHorizontal: 12,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 11,
  },
  current: { backgroundColor: 'white', borderWidth: 1, borderColor: '#DFD8FB' },
  number: { width: 23, height: 23, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
})
