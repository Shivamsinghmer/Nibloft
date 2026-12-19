import { Dash } from './components/Dash'
import { Lumi } from './components/Lumi'
import { AppMarks, marksIn } from './components/AppMarks'
import { ModelView, Portrait } from './components/ModelView'
import * as Haptics from 'expo-haptics'
import LottieView from 'lottie-react-native'
import { isLoaded } from 'expo-font'
import codes from './data/icon-codes.json'
import React, { createContext, useContext, useEffect, useRef } from 'react'
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import { motions } from './mascotAnimations'
import glyphs from './data/hugeicons.json'
import { Theme, useTheme, SceneCovered } from './theme'
import { Enter, scrolling } from './components/Motion'
import { duration } from './services/motion'
import { names } from './model'
export const ink = '#2C204A',
  purple = '#6945D6',
  sub = '#736888',
  paper = '#FCFAFF',
  line = '#E9E4F3',
  mint = '#6AE5CC'
export const accents = ['#FFCF58', mint, '#C2ACFF'],
  tints = ['#FFF1C6', '#D7F9F0', '#EAE3FF'],
  inks = ['#8C5300', '#096756', '#533899']
export const rooms = [
  require('../assets/room-sky.png'),
  require('../assets/room-tree.png'),
  require('../assets/room-moon.png'),
  require('../assets/room-reef.jpg'),
  require('../assets/room-bloom.jpg'),
  require('../assets/room-aurora.jpg'),
]
export const loft = require('../assets/loft.png')
export const Icon = React.memo(function Icon({
  n,
  size = 22,
  color = ink,
  fill = 'none',
  weight = 1.9,
}: {
  n: string
  size?: number
  color?: string
  fill?: string
  weight?: number
}) {
  const { rtl } = useTheme()
  const mirror = rtl && ['arrow', 'back', 'next'].includes(n) ? { transform: [{ scaleX: -1 }] } : undefined
  // A single glyph avoids mounting an SVG subtree on Android's UI thread.
  // Preserve SVG for two-tone artwork, uncommon weights and startup before fonts load.
  const code = codes[(n + '_' + Math.round(weight * 100)) as keyof typeof codes]
  if (Platform.OS === 'android' && fill === 'none' && code && isLoaded('NibloftIcons')) {
    return (
      <Text
        accessible={false}
        importantForAccessibility="no"
        allowFontScaling={false}
        style={[
          {
            fontFamily: 'NibloftIcons',
            color,
            fontSize: size,
            includeFontPadding: false,
            width: size,
            height: size,
            textAlign: 'center',
          },
          mirror,
        ]}
      >
        {String.fromCharCode(code)}
      </Text>
    )
  }
  const data = glyphs[n as keyof typeof glyphs]
  const xml =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="' +
    color +
    '" fill="' +
    fill +
    '" stroke="' +
    color +
    '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' +
    weight +
    '">' +
    data +
    '</svg>'
  return <SvgXml xml={xml} width={size} height={size} style={mirror} />
})
export function Txt({
  children,
  size = 16,
  color = ink,
  font = 'Body',
  center = false,
  style,
  ...props
}: TextProps & { size?: number; color?: string; font?: string; center?: boolean }) {
  const { rtl, mature } = useTheme()
  return (
    <Text
      {...props}
      maxFontSizeMultiplier={1.45}
      style={[
        {
          fontFamily: mature && font === 'Round' ? 'Bold' : font,
          letterSpacing: mature && font === 'Round' && !rtl ? -0.35 : undefined,
          fontSize: size,
          color,
          includeFontPadding: false,
          textAlign: center ? 'center' : rtl ? 'right' : 'left',
          writingDirection: rtl ? 'rtl' : 'auto',
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}
type TapProps = {
  children: React.ReactNode
  onPress: () => void
  long?: () => void
  style?: StyleProp<ViewStyle>
  label?: string
  disabled?: boolean
  rowFeedback?: boolean
  checked?: boolean
  selected?: boolean
  expanded?: boolean
  id?: string
}
export function Tap({
  children,
  style,
  onPress,
  long,
  rowFeedback,
  label,
  disabled,
  selected,
  checked,
  expanded,
  id,
}: TapProps) {
  const scale = useRef(new Animated.Value(1)).current
  const { still } = useTheme()
  function move(toValue: number) {
    if (!still) Animated.spring(scale, { toValue, speed: 42, bounciness: 4, useNativeDriver: true }).start()
  }
  return (
    <Pressable
      testID={id}
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityState={{ disabled, selected, checked, expanded }}
      accessibilityLabel={label}
      disabled={disabled}
      onPressIn={rowFeedback ? undefined : () => move(0.97)}
      onPressOut={rowFeedback ? undefined : () => move(1)}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {})
        onPress()
      }}
      onLongPress={long}
      style={({ pressed }) => [
        style,
        disabled && { opacity: 0.5 },
        pressed && rowFeedback && { backgroundColor: '#EDE7FF', borderRadius: 12 },
      ]}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          transform: [{ scale }],
        }}
      >
        {children}
      </Animated.View>
    </Pressable>
  )
}
export function Action({
  onPress,
  text,
  icon = 'arrow',
  soft,
  disabled,
  id,
}: {
  onPress: () => void
  text: string
  icon?: string
  soft?: boolean
  disabled?: boolean
  id?: string
}) {
  const { mature } = useTheme()
  const brands = marksIn(text)
  const color = soft ? purple : '#fff'
  return (
    <Tap
      id={id}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.action,
        soft && { backgroundColor: '#EFEAFF', borderBottomColor: '#DDD2FA' },
        mature && { borderRadius: 16, borderBottomWidth: 0, minHeight: 52 },
      ]}
    >
      <Txt center color={color} size={17} font="Bold" style={{ flexShrink: 1 }}>
        {text}
      </Txt>
      <View style={{ width: 10 }} />
      {brands.length ? <AppMarks names={brands} size={16} /> : <Icon n={icon} color={color} />}
    </Tap>
  )
}
export function Round({
  icon,
  onPress,
  label,
  disabled = false,
  glass = false,
  active = false,
  size = 44,
}: {
  icon: string
  onPress: () => void
  label: string
  disabled?: boolean
  glass?: boolean
  active?: boolean
  size?: number
}) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      label={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        justifyContent: 'center',
        backgroundColor: glass ? '#26184B95' : active ? purple : '#F0EBFE',
        borderWidth: glass ? 1 : 0,
        borderColor: '#FFFFFF65',
      }}
    >
      <Icon n={icon} size={size * 0.49} color={glass || active ? 'white' : purple} />
    </Tap>
  )
}
const InGroup = createContext(false)
export function SettingGroup({ children }: { children: React.ReactNode }) {
  const { mature } = useTheme()
  return (
    <InGroup.Provider value={true}>
      <View
        style={{
          borderRadius: mature ? 20 : 25,
          backgroundColor: 'white',
          borderColor: line,
          borderWidth: 1,
          overflow: 'hidden',
        }}
      >
        {React.Children.toArray(children).map((item, index) => (
          <View
            key={index}
            style={{ borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: line }}
          >
            {item}
          </View>
        ))}
      </View>
    </InGroup.Provider>
  )
}
export function Row({
  title,
  subtext,
  icon,
  onPress,
  chosen = false,
  tone = 2,
  lead,
  end,
  checked,
  disabled,
}: {
  title: string
  subtext?: string
  icon?: string
  onPress: () => void
  chosen?: boolean
  tone?: number
  lead?: React.ReactNode
  end?: React.ReactNode
  checked?: boolean
  disabled?: boolean
}) {
  const grouped = useContext(InGroup)
  const { mature } = useTheme()
  return (
    <Tap
      onPress={onPress}
      selected={checked === undefined ? chosen : undefined}
      checked={checked}
      disabled={disabled}
      style={[
        styles.row,
        mature && { borderBottomWidth: 1, borderRadius: 18 },
        grouped && {
          borderRadius: 0,
          borderWidth: 0,
          borderBottomWidth: 0,
          minHeight: mature ? 58 : 68,
          paddingVertical: mature ? 9 : 12,
        },
        chosen && { borderColor: '#9274E7', backgroundColor: '#F8F4FF' },
      ]}
    >
      {lead ??
        (marksIn(title + ' ' + subtext).length ? (
          <AppMarks names={marksIn(title + ' ' + subtext)} size={19} />
        ) : null) ??
        (icon && (
          <View
            style={[
              styles.tile,
              { backgroundColor: tints[tone] },
              mature && { width: 36, height: 36, borderRadius: 12 },
            ]}
          >
            <Icon n={icon} color={inks[tone]} size={mature ? 20 : 24} />
          </View>
        ))}
      <View style={{ flex: 1, marginHorizontal: 12, gap: 3 }}>
        <Txt font="Bold" size={16}>
          {title}
        </Txt>
        {!!subtext && (
          <Txt size={13} color={sub}>
            {subtext}
          </Txt>
        )}
      </View>
      {end ?? <Icon n={chosen ? 'check' : 'next'} color={chosen ? purple : '#8B7CA7'} size={19} />}
    </Tap>
  )
}
export function Mascot({
  who,
  size,
  motion = 0,
  beat = 0,
  still: freeze = false,
  model = false,
  controls,
}: {
  who: number
  size: number
  motion?: number
  beat?: number
  still?: boolean
  model?: boolean
  controls?: import('./three/homeReactions').ModelControls
}) {
  const { still, lumi, dash } = useTheme()
  // A foreground character replaces the entire previous layer, including GL, shadow and poster.
  if (React.useContext(SceneCovered) === 'replace')
    return <View pointerEvents="none" style={{ width: size, height: size }} />
  const avatar = who === 0 && dash ? 4 : who === 2 && lumi ? 3 : who
  const frozen = still || freeze
  const flat =
    avatar === 4 ? (
      <Dash size={size} />
    ) : avatar === 3 ? (
      <Lumi size={size} />
    ) : frozen && motion === 0 ? (
      <Portrait who={who} size={size} />
    ) : (
      <FlatMascot who={who} size={size} motion={motion} beat={beat} frozen={frozen} />
    )
  return model ? (
    <ModelView
      controls={controls}
      key={avatar}
      who={avatar}
      size={size}
      beat={beat}
      motion={motion}
      still={frozen}
    >
      {flat}
    </ModelView>
  ) : (
    flat
  )
}

// Once the GL surface is visible, the fallback should stop doing animation work.
const FlatMascot = React.memo(function FlatMascot({
  who,
  size,
  motion,
  beat,
  frozen,
}: {
  who: number
  size: number
  motion: number
  beat: number
  frozen: boolean
}) {
  const anim = useRef<LottieView>(null)
  const bounce = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (frozen) {
      anim.current?.reset()
      bounce.setValue(0)
      return
    }
    anim.current?.play()
    if (beat || motion) {
      bounce.setValue(0)
      const animation = Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: [125, 200, 330][who], useNativeDriver: true }),
        Animated.spring(bounce, { toValue: 0, speed: 14, bounciness: 10, useNativeDriver: true }),
      ])
      animation.start()
      return () => animation.stop()
    }
  }, [frozen, motion, beat, who, bounce])
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        transform: [
          { translateY: Animated.multiply(bounce, -size * [0.09, 0.035, 0.055][who]) },
          {
            rotate: bounce.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', ['9deg', '-7deg', '4deg'][who]],
            }),
          },
        ],
      }}
    >
      <LottieView
        ref={anim}
        key={who + '-' + motion + '-' + beat + '-' + frozen}
        source={motions[5 * who + (motion > 4 ? 2 : motion)]}
        autoPlay={!frozen}
        progress={frozen ? 0.27 : undefined}
        speed={who === 2 ? 0.85 : 1}
        loop
        renderMode={frozen ? 'SOFTWARE' : 'AUTOMATIC'}
        style={{ width: size, height: size }}
      />
    </Animated.View>
  )
})
export function Cast({ width, onPick }: { width: number; onPick: (i: number) => void }) {
  const w = Math.min(width, 525)
  return (
    <View
      style={{
        width: w,
        flexDirection: 'row',
        direction: 'ltr',
        alignSelf: 'center',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      {names.map((n, i) => (
        <Tap
          label={n}
          onPress={() => onPick(i)}
          key={n}
          style={{ width: w * 0.322, justifyContent: 'flex-end' }}
        >
          <Mascot who={i} size={w * (i === 1 ? 0.44 : 0.384)} />
        </Tap>
      ))}
    </View>
  )
}
export { Theme, useTheme, Enter }
export function Sheet({
  preview = false,
  backPage,
  notice,
  overlay,
  page,
  visible,
  onBack,
  onClose,
  title,
  children,
}: {
  backPage?: string
  preview?: boolean
  notice?: React.ReactNode
  overlay?: React.ReactNode
  page?: string
  onBack?: () => void
  visible: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}) {
  const { t, rtl, still, mature } = useTheme(),
    insets = useSafeAreaInsets()
  const last = useRef<{ page?: string; back?: string }>({})
  React.useLayoutEffect(() => {
    last.current = visible ? { page, back: backPage } : {}
  }, [visible, page, backPage])
  const returning = page === last.current.back
  const move = !last.current.page ? 'still' : returning !== rtl ? 'left' : 'right'
  const content = (
    <KeyboardAvoidingView
      accessibilityElementsHidden={!!overlay}
      importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
      style={{
        flex: 1,
        backgroundColor: preview ? '#1C123621' : '#1C123677',
        justifyContent: 'flex-end',
        direction: rtl ? 'rtl' : 'ltr',
      }}
      behavior="padding"
    >
      <Pressable accessibilityLabel={t('Close')} onPress={onClose} style={StyleSheet.absoluteFill} />
      <Enter
        kind="sheet"
        ms={duration.panel}
        style={{
          alignSelf: 'center',
          backgroundColor: paper,
          width: '100%',
          maxWidth: 610,
          maxHeight: '92%',
          borderTopLeftRadius: mature ? 26 : 34,
          borderTopRightRadius: mature ? 26 : 34,
          paddingHorizontal: 16,
          paddingBottom: Math.max(18, insets.bottom + 8),
        }}
      >
        <View
          style={{
            height: 5,
            width: 40,
            borderRadius: 6,
            backgroundColor: '#D9D0EA',
            alignSelf: 'center',
            marginVertical: 12,
          }}
        />
        <Enter key={page} kind={move} style={{ flexShrink: 1 }}>
          <View style={[styles.between, { marginBottom: 12, paddingStart: onBack ? 0 : 4 }]}>
            {onBack && <Round label={t('Back')} icon="back" onPress={onBack} />}
            <Txt accessibilityRole="header" font="Round" size={mature ? 23 : 26} style={{ flex: 1 }}>
              {title}
            </Txt>
            <Round label={t('Close')} icon="close" onPress={onClose} />
          </View>
          {notice}
          {/* The language picker owns its virtualized scroll container. */}
          {page === 'language' ? (
            children
          ) : (
            <ScrollView
              {...scrolling}
              scrollEnabled={page !== 'game' && page !== 'pairs'}
              contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          )}
        </Enter>
      </Enter>
    </KeyboardAvoidingView>
  )
  return (
    <Modal
      transparent
      visible={visible}
      onRequestClose={onBack ?? onClose}
      animationType={still ? 'none' : 'fade'}
      statusBarTranslucent
      hardwareAccelerated
    >
      {content}
      {overlay}
    </Modal>
  )
}
export const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  row: {
    borderRadius: 21,
    backgroundColor: 'white',
    borderColor: line,
    borderWidth: 1.4,
    borderBottomWidth: 3,
    padding: 12,
    justifyContent: 'center',
    minHeight: 68,
  },
  action: {
    borderRadius: 22,
    backgroundColor: purple,
    borderBottomWidth: 4,
    borderBottomColor: '#4D26AE',
    minHeight: 59,
    paddingVertical: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  wrap: { width: '100%', alignSelf: 'center', maxWidth: 610, paddingHorizontal: 21 },
  logo: { width: 130, height: 34, resizeMode: 'contain' },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.3,
    borderColor: '#E0D7F7',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  input: { fontFamily: 'Body', fontSize: 16, padding: 14, flex: 1, color: ink, minHeight: 50 },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: line,
    borderRadius: 24,
    padding: 16,
    gap: 10,
  },
  paper: { backgroundColor: paper, borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  shadow: {
    shadowColor: '#281545',
    shadowOpacity: 0.13,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 5,
  },
})
