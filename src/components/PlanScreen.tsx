import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import type { PurchasesPackage } from 'react-native-purchases'
import { Icon, Tap, Txt, ink, purple, useTheme } from '../ui'
import { PlanUsage } from './PlanUsage'
import { PlanRegion } from './PlanRegion'
import prices from '../data/preview-prices.json'
import { ProCelebration } from './ProCelebration'
import { Dash } from './Dash'
import { Lumi } from './Lumi'
import { rooms } from '../ui'
import { Enter, scrolling } from './Motion'
import type { StoreBalance } from '../services/storeRules'

const cast = [
  require('../../assets/previews/zippy.png'),
  require('../../assets/previews/folio.png'),
  require('../../assets/previews/inky.png'),
]
type Props = {
  celebrate?: boolean
  who: number
  plan: StoreBalance
  options: PurchasesPackage[]
  busy: boolean
  notice: string
  close: () => void
  run: (action: 'list' | 'restore' | 'manage' | PurchasesPackage) => void
}
export function PlanScreen(props: Props) {
  const { still } = useTheme()
  return (
    <Modal
      visible
      animationType={still ? 'none' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={props.close}
    >
      <SafeAreaProvider>
        <PlanContent {...props} />
      </SafeAreaProvider>
    </Modal>
  )
}

function PlanContent({ celebrate, who, plan, options, busy, notice, close, run }: Props) {
  const { width, height } = useWindowDimensions()
  const dark = useColorScheme() === 'dark'
  const { t, rtl, still } = useTheme()
  const insets = useSafeAreaInsets()
  const [selected, choose] = useState('MONTHLY')
  const choice = options.find((item) => item.packageType === selected) ?? options[0]
  const monthly = options.find((item) => item.packageType === 'MONTHLY')?.product
  const yearly = options.find((item) => item.packageType === 'ANNUAL')?.product
  // Test prices are previews only. Real checkout always uses the localized store product.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  const [region, setRegion] = useState<keyof typeof prices>(
    zone === 'Asia/Dubai'
      ? 'AE'
      : zone === 'Europe/London'
        ? 'GB'
        : zone.startsWith('Europe/')
          ? 'EU'
          : zone.startsWith('America/')
            ? 'US'
            : 'IN',
  )
  const price = (item: PurchasesPackage) =>
    plan.simulation ? prices[region][item.packageType === 'ANNUAL' ? 1 : 0] : item.product.priceString
  const savings = plan.simulation
    ? 16
    : monthly && yearly && monthly.currencyCode === yearly.currencyCode && monthly.price > 0
      ? Math.floor(100 * (1 - yearly.price / (monthly.price * 12)))
      : 0
  const text = dark ? '#F9F5FF' : ink,
    body = dark ? '#CBC3DD' : '#655B79',
    surface = dark ? '#211C34' : '#FFFDFF'
  const accent = dark ? '#CDBCFF' : purple
  const hero = Math.max(126, Math.min(184, height * 0.19))
  const drift = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (still) return
    const motion = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: -6, duration: 1800, useNativeDriver: true, isInteraction: false }),
        Animated.timing(drift, { toValue: 0, duration: 1800, useNativeDriver: true, isInteraction: false }),
      ]),
    )
    motion.start()
    return () => motion.stop()
  }, [still, drift])
  const active = plan.active
  const heading = active
    ? t(celebrate ? 'Welcome to Pro!' : 'Your Pro plan')
    : t('More time with {name}').replace('{name}', ['Zippy', 'Folio', 'Inky'][who])
  const trial = plan.simulation
  const label = active
    ? t('Done')
    : !choice
      ? t('Try again')
      : trial
        ? t('Try Pro')
        : t('Subscribe with Google Play')
  return (
    <View style={{ flex: 1, backgroundColor: surface, direction: rtl ? 'rtl' : 'ltr' }}>
      <ScrollView {...scrolling} contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <ImageBackground
          source={require('../../assets/previews/sky-2.png')}
          fadeDuration={0}
          style={{
            height: hero + insets.top + 26,
            alignItems: 'center',
            overflow: 'hidden',
            backgroundColor: '#201941',
            paddingTop: insets.top,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 49 }}>
            <Image
              source={require('../../assets/light.png')}
              resizeMode="contain"
              style={{ width: 108, height: 30 }}
            />
            <View
              style={{
                backgroundColor: '#FFE09A',
                borderRadius: 9,
                paddingHorizontal: 9,
                paddingVertical: 4,
              }}
            >
              <Txt font="Bold" color="#462F60" size={12} style={{ letterSpacing: 1.2 }}>
                PRO
              </Txt>
            </View>
          </View>
          <Tap
            id="close-plan"
            label={t('Close')}
            onPress={close}
            style={{
              position: 'absolute',
              top: insets.top + 3,
              start: 14,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 22,
              backgroundColor: '#FFFFFF21',
            }}
          >
            <Icon n="close" color="white" size={21} />
          </Tap>
          <View
            style={{
              position: 'absolute',
              bottom: 52,
              width: Math.min(355, width * 0.86),
              height: hero * 0.42,
              borderRadius: 190,
              borderWidth: 1,
              borderColor: '#FFEDFF77',
              transform: [{ rotate: '-11deg' }],
            }}
          />
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: [0.16, 0.28, 0.73, 0.87][i] * width,
                bottom: hero * [0.71, 0.39, 0.66, 0.37][i],
              }}
            >
              <Icon n="shine" size={i % 2 ? 14 : 22} color="#FFE6A2" />
            </View>
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              bottom: 12,
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'center',
              transform: [{ translateY: drift }],
            }}
          >
            {[(who + 2) % 3, who, (who + 1) % 3].map((idx, i) => {
              const main = i === 1
              const size = Math.min((hero - 18) * (main ? 0.95 : 0.68), width * (main ? 0.54 : 0.34))
              return (
                <Image
                  key={idx}
                  source={cast[idx]}
                  fadeDuration={0}
                  resizeMode="contain"
                  style={{
                    height: size,
                    width: size,
                    marginHorizontal: -size * 0.105,
                    marginBottom: main ? 0 : 6,
                    zIndex: main ? 2 : 1,
                    transform: [{ rotate: main ? '0deg' : i === 0 ? '-12deg' : '12deg' }],
                  }}
                />
              )
            })}
          </Animated.View>
        </ImageBackground>
        <View
          style={{
            backgroundColor: surface,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            marginTop: -26,
            paddingHorizontal: width < 370 ? 14 : 20,
            paddingTop: 16,
            flexGrow: 1,
          }}
        >
          <View
            style={{
              width: '100%',
              alignSelf: 'center',
              maxWidth: 485,
              gap: 11,
              paddingBottom: 14,
              flexGrow: 1,
              justifyContent: 'space-evenly',
            }}
          >
            <View style={{ gap: 6 }}>
              <Txt
                font="Bold"
                size={width < 370 ? 23 : 26}
                center
                color={text}
                style={{ letterSpacing: -0.65 }}
              >
                {heading}
              </Txt>
              {active && (
                <Txt size={15} center color={body}>
                  {t('Remaining')}
                </Txt>
              )}
            </View>
            <View
              style={{
                backgroundColor: dark ? '#302842' : '#F5F2FC',
                borderRadius: 20,
                padding: active ? 16 : 12,
              }}
            >
              <PlanUsage usage={plan} dark={dark} compare={!active} />
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: dark ? '#302940' : '#F7F3FF',
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 9,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row' }}>
                <Lumi size={43} />
                <View style={{ marginStart: -12, marginTop: 6 }}>
                  <Dash size={43} />
                </View>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Txt color={text} size={15} font="Bold">
                  {t('Lumi & Dash')}
                </Txt>
                <Txt color={body} size={13}>
                  {t('3 extra rooms · Photo chat')}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row' }}>
                {rooms.slice(3).map((source, i) => (
                  <Image
                    key={i}
                    source={source}
                    resizeMethod="resize"
                    style={{
                      width: 30,
                      height: 45,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: surface,
                      marginStart: -9,
                      transform: [{ rotate: (i - 1) * 10 + 'deg' }],
                    }}
                  />
                ))}
              </View>
            </View>
            {trial && !active && <PlanRegion dark={dark} region={region} select={setRegion} />}
            {active ? (
              <Enter
                kind="rise"
                style={{
                  backgroundColor: dark ? '#352C51' : '#F2EEFF',
                  borderRadius: 21,
                  gap: 10,
                  padding: 18,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icon n="check" color={accent} />
                  <Txt size={18} font="Bold" color={text}>
                    {t('Pro is active')}
                  </Txt>
                </View>
                <Txt color={body} size={15}>
                  {t(active.renews ? 'Renews' : 'Expires')} · {new Date(active.until).toLocaleString()}
                </Txt>

                {!trial && (
                  <Tap id="manage-plan" onPress={() => run('manage')} style={styles.link}>
                    <Txt font="Bold" color={accent}>
                      {t('Manage in Google Play')}
                    </Txt>
                  </Tap>
                )}
              </Enter>
            ) : options.length > 0 ? (
              <View style={{ gap: 10 }}>
                {options.map((item) => {
                  const chosen = choice === item,
                    annual = item.packageType === 'ANNUAL'
                  return (
                    <Tap
                      key={item.identifier}
                      selected={chosen}
                      disabled={busy}
                      id={'test-' + item.packageType}
                      onPress={() => choose(item.packageType)}
                      style={{
                        paddingHorizontal: 15,
                        minHeight: 60,
                        paddingVertical: 8,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        borderWidth: 2,
                        borderColor: chosen ? accent : dark ? '#443D58' : '#E7E2EF',
                        borderRadius: 19,
                        backgroundColor: chosen ? (dark ? '#372E55' : '#F4F0FF') : surface,
                      }}
                    >
                      <View
                        style={{
                          width: 23,
                          marginEnd: 11,
                          height: 23,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 12,
                          borderWidth: 1.6,
                          borderColor: chosen ? accent : '#ADA5BE',
                          backgroundColor: chosen ? accent : 'transparent',
                        }}
                      >
                        {chosen && <Icon n="check" size={15} color={dark ? ink : 'white'} />}
                      </View>
                      <View
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 7,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Txt font="Bold" color={text} size={17}>
                          {t(annual ? 'Yearly' : 'Monthly')}
                        </Txt>
                        {annual && savings > 0 && savings < 100 && (
                          <View
                            style={{
                              backgroundColor: '#C8F6E2',
                              borderRadius: 8,
                              paddingHorizontal: 7,
                              paddingVertical: 4,
                            }}
                          >
                            <Txt font="Bold" size={12} color="#115D47">
                              {t('Save {n}%').replace('{n}', String(savings))}
                            </Txt>
                          </View>
                        )}
                      </View>
                      <View style={{ maxWidth: '46%', alignItems: 'flex-end', gap: 2 }}>
                        <Txt color={text} font="Bold" size={18} style={{ fontVariant: ['tabular-nums'] }}>
                          {price(item)}
                        </Txt>
                        <Txt color={body} size={13}>
                          {t(annual ? 'per year' : 'per month')}
                        </Txt>
                      </View>
                    </Tap>
                  )
                })}
              </View>
            ) : busy ? (
              <ActivityIndicator style={{ height: 125 }} color={accent} />
            ) : null}
            <Txt size={13} color={body} center style={{ lineHeight: 19 }}>
              {t('One credit per chat or AI plan. Voice includes calls, dictation and cloud read-aloud.')}
            </Txt>
          </View>
        </View>
      </ScrollView>
      <View
        style={{
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: dark ? '#504764' : '#DFD8EB',
          paddingTop: 12,
          paddingHorizontal: 22,
          paddingBottom: Math.max(insets.bottom, 6),
          backgroundColor: surface,
        }}
      >
        <View style={{ maxWidth: 485, alignSelf: 'center', width: '100%', gap: 5 }}>
          {!!notice && notice !== 'Welcome to Pro!' && (
            <Txt accessibilityLiveRegion="polite" center color={accent} font="Bold" size={14}>
              {t(notice)}
            </Txt>
          )}
          <Txt center color={body} size={13} style={{ marginBottom: 6 }}>
            {trial
              ? t('Test Store · No real charges')
              : t('Renews automatically until cancelled in Google Play.')}
          </Txt>
          <Tap
            id="plan-continue"
            disabled={busy}
            onPress={() => (active ? close() : run(choice ?? 'list'))}
            style={{
              backgroundColor: purple,
              borderRadius: 19,
              minHeight: 56,
              alignItems: 'center',
              justifyContent: 'center',
              padding: 12,
              opacity: busy ? 0.66 : 1,
            }}
          >
            {busy ? (
              <ActivityIndicator color="white" />
            ) : (
              <Txt font="Bold" size={17} color="white" center style={{ flexShrink: 1 }}>
                {label}
                {!active && choice
                  ? ' · ' +
                    price(choice) +
                    ' ' +
                    t(choice.packageType === 'ANNUAL' ? 'per year' : 'per month')
                  : ''}
              </Txt>
            )}
          </Tap>
          <Tap id="test-restore" disabled={busy} style={styles.link} onPress={() => run('restore')}>
            <Txt center color={accent} font="Bold" size={14}>
              {t('Restore purchases')}
            </Txt>
          </Tap>
        </View>
      </View>
      {celebrate && active && <ProCelebration />}
    </View>
  )
}
const styles = StyleSheet.create({ link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' } })
