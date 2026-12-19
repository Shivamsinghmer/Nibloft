import React, { useState } from 'react'
import { View, Modal, Pressable, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import prices from '../data/preview-prices.json'
import { marketFlag } from '../services/marketFlags'
import { Icon, Tap, Txt, ink, purple, useTheme } from '../ui'
import { Enter, scrolling } from './Motion'

type Market = keyof typeof prices
const markets: Record<Market, [string, string]> = {
  IN: ['India', 'INR'],
  US: ['United States', 'USD'],
  GB: ['United Kingdom', 'GBP'],
  EU: ['Europe', 'EUR'],
  AE: ['United Arab Emirates', 'AED'],
}
function Flag({ code }: { code: Market }) {
  return (
    <View style={styles.flag}>
      <SvgXml xml={marketFlag(code)} width={30} height={20} />
    </View>
  )
}
export function PlanRegion({
  region,
  select,
  dark,
}: {
  region: Market
  select: (code: Market) => void
  dark: boolean
}) {
  const [opened, open] = useState(false)
  const { t, rtl, still } = useTheme()
  const insets = useSafeAreaInsets()
  const surface = dark ? '#211C34' : '#FFFDFF'
  const color = dark ? '#F9F5FF' : ink
  const body = dark ? '#CBC3DD' : '#655B79'
  const accent = dark ? '#CDBCFF' : purple
  const soft = dark ? '#372E55' : '#F2EDFF'
  const dismiss = () => open(false)
  return (
    <View style={styles.line}>
      <Txt color={body} font="Bold" size={14} style={{ flexShrink: 1 }}>
        {t('Preview pricing')}
      </Txt>
      <Tap
        id="price-region"
        label={t('Preview pricing') + ' · ' + markets[region].join(' · ')}
        expanded={opened}
        onPress={() => open(true)}
        style={{
          backgroundColor: soft,
          borderRadius: 22,
          minHeight: 44,
          justifyContent: 'center',
          paddingHorizontal: 14,
        }}
      >
        <Flag code={region} />
        <Txt color={accent} font="Bold" size={15} style={{ marginEnd: 10 }}>
          {markets[region][1]}
        </Txt>
        <Icon n="down" size={16} color={accent} />
      </Tap>
      {opened && (
        <Modal
          transparent
          visible
          animationType={still ? 'none' : 'fade'}
          navigationBarTranslucent
          statusBarTranslucent
          onRequestClose={dismiss}
        >
          <View style={[styles.layer, { paddingTop: insets.top + 14, direction: rtl ? 'rtl' : 'ltr' }]}>
            <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={dismiss} />
            <Enter
              kind="sheet"
              style={[
                styles.sheet,
                { backgroundColor: surface, paddingBottom: Math.max(18, insets.bottom + 8) },
              ]}
            >
              <View style={styles.head}>
                <Txt font="Bold" size={21} color={color} style={{ flex: 1 }}>
                  {t('Preview pricing')}
                </Txt>
                <Tap
                  id="dismiss-region"
                  label={t('Close')}
                  onPress={dismiss}
                  style={[styles.close, { backgroundColor: soft }]}
                >
                  <Icon n="close" size={19} color={accent} />
                </Tap>
              </View>
              <ScrollView
                {...scrolling}
                bounces={false}
                style={{ flexShrink: 1 }}
                contentContainerStyle={{ gap: 4 }}
              >
                {(Object.keys(markets) as Market[]).map((code) => {
                  const chosen = region === code
                  const [country, currency] = markets[code]
                  return (
                    <Tap
                      key={code}
                      id={'market-' + code}
                      selected={chosen}
                      label={country + ' · ' + currency}
                      onPress={() => {
                        select(code)
                        dismiss()
                      }}
                      style={[styles.row, { backgroundColor: chosen ? soft : surface }]}
                    >
                      <Flag code={code} />
                      <Txt
                        font="Bold"
                        color={chosen ? accent : color}
                        size={16}
                        style={{ flex: 1, marginEnd: 8 }}
                      >
                        {country}
                      </Txt>
                      <Txt color={chosen ? accent : body} size={14} font="Bold">
                        {currency}
                      </Txt>
                      <View style={styles.check}>
                        {chosen && <Icon n="check" size={18} color={accent} />}
                      </View>
                    </Tap>
                  )
                })}
              </ScrollView>
            </Enter>
          </View>
        </Modal>
      )}
    </View>
  )
}
const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingStart: 4,
  },
  flag: { marginEnd: 12, width: 30, height: 20, borderRadius: 4, overflow: 'hidden' },
  layer: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#150D30A8' },
  sheet: {
    maxHeight: '100%',
    alignSelf: 'center',
    maxWidth: 520,
    width: '100%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 18,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 10, marginBottom: 12 },
  close: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center' },
  row: {
    minHeight: 58,
    borderRadius: 17,
    justifyContent: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  check: { width: 20, marginStart: 12 },
})
