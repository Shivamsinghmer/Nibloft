import { AppMarks, marksIn } from './AppMarks'
import { WorkActivity } from './WorkActivity'
import React, { useEffect, useRef } from 'react'
import {
  Animated,
  AppState,
  Easing,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { currentDialog, decideDialog, type Dialog } from '../services/dialogs'
import { Icon, Mascot, Tap, Txt, ink, paper, purple, rooms, useTheme } from '../ui'

const ease = Easing.bezier(0.22, 1, 0.36, 1)

// Keep the measured text and the native label at the same scale even when
// Android changes its font settings with an approval already on screen.
function ReviewText({ size = 16, style, ...props }: React.ComponentProps<typeof Txt>) {
  const scale = Math.min(1.45, useWindowDimensions().fontScale)
  const leading = StyleSheet.flatten(style)?.lineHeight
  return (
    <Txt
      {...props}
      size={size * scale}
      allowFontScaling={false}
      style={[style, leading ? { lineHeight: leading * scale } : undefined]}
    />
  )
}

export function CompanionDialog({ dialog, who }: { dialog: Dialog; who: number }) {
  const { t, rtl, still, mature } = useTheme()
  const { height, width, fontScale } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const progress = useRef(new Animated.Value(still ? 1 : 0)).current
  const busy = useRef(false)
  const { title, message, buttons } = dialog
  const danger = buttons.some((b) => b.style === 'destructive')
  const success = !buttons.length && (message === t('Done') || title === t('Done'))
  const primary = buttons.filter((b) => b.style !== 'cancel')
  const cancel = buttons.find((b) => b.style === 'cancel')
  const body = success && message === t('Done') ? title : message
  const heading = success ? t('Done') : title
  const brands = marksIn(title)
  const compact = height < 575 || fontScale > 1.28
  const pinHeading = mature && height >= 490 && heading.length <= (compact ? 24 : 50) && brands.length <= 2
  const size = compact ? 54 : 92
  const actor = [0, 1, 2].includes(who) ? who : 0
  const tint = danger ? '#AE3156' : success ? '#13765D' : purple
  const sideBySide =
    width >= 335 &&
    fontScale <= 1.1 &&
    primary.length === 1 &&
    !!cancel &&
    buttons.every((b) => (b.text?.length ?? 0) <= 13)
  const canDismiss = !!cancel || !buttons.length
  useEffect(() => {
    Keyboard.dismiss()
    if (still) {
      progress.setValue(1)
      return
    }
    const enter = Animated.timing(progress, {
      toValue: 1,
      duration: 250,
      easing: ease,
      useNativeDriver: true,
    })
    enter.start()
    return () => enter.stop()
  }, [progress, still])
  function choose(index?: number) {
    if (busy.current || currentDialog() !== dialog || AppState.currentState !== 'active') return
    busy.current = true
    const finish = () => decideDialog(dialog, AppState.currentState === 'active' ? index : undefined)
    if (still) return finish()
    Animated.timing(progress, { toValue: 0, duration: 150, easing: ease, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) finish()
        else busy.current = false
      },
    )
  }
  const button = (choice: Dialog['buttons'][number]) => {
    const muted = choice.style === 'cancel'
    const destructive = choice.style === 'destructive'
    const index = buttons.indexOf(choice)
    const text = choice.text || t('Done')
    const edit = text === t('Edit')
    const secondary = muted || edit
    return (
      <Tap
        key={index}
        label={text}
        id={'dialog-choice-' + index}
        onPress={() => choose(index)}
        style={[
          s.button,
          sideBySide && { flex: 1 },
          secondary ? s.quiet : destructive ? s.destructive : s.confirm,
          mature && { borderBottomWidth: 0, borderRadius: 15, minHeight: 48 },
          mature && muted && !sideBySide && { backgroundColor: 'transparent' },
        ]}
      >
        {marksIn(text).length ? (
          <AppMarks names={marksIn(text)} />
        ) : (
          !secondary && <Icon n={destructive ? 'delete' : 'check'} color="white" size={19} weight={2.3} />
        )}
        <ReviewText
          font="Bold"
          center
          size={16}
          color={secondary ? ink : 'white'}
          style={{ flexShrink: 1, marginStart: secondary ? 0 : 7 }}
        >
          {text}
        </ReviewText>
      </Tap>
    )
  }
  const maxHeight = height - insets.top - insets.bottom - 38
  return (
    <View
      key={`${width}-${height}-${fontScale}`}
      style={[
        s.overlay,
        mature && { paddingHorizontal: 14 },
        { direction: rtl ? 'rtl' : 'ltr', paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
      accessibilityViewIsModal
      onAccessibilityEscape={() => {
        if (canDismiss) choose()
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: '#1E123D99' }]}>
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (canDismiss) choose()
          }}
        />
      </Animated.View>
      <Animated.View
        style={[
          s.card,
          mature && { borderRadius: 24, maxWidth: 470 },
          {
            maxHeight,
            opacity: progress,
            transform: [
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
            ],
          },
        ]}
      >
        {pinHeading ? (
          <View style={s.reviewTop}>
            {brands.length > 0 ? (
              <AppMarks names={brands} size={27} />
            ) : (
              <View style={[s.token, { backgroundColor: tint + '16' }]}>
                <Icon
                  n={danger ? 'delete' : success ? 'check' : dialog.details?.length ? 'key' : 'spark'}
                  color={tint}
                  size={22}
                />
              </View>
            )}
            <ReviewText
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              font="Bold"
              style={{ flex: 1 }}
              size={heading.length > 40 ? 17 : 20}
            >
              {heading}
            </ReviewText>
            {canDismiss && (
              <Tap label={t('Close')} onPress={() => choose()} style={s.dismiss}>
                <Icon n="close" size={20} />
              </Tap>
            )}
          </View>
        ) : (
          !mature &&
          height >= 390 && (
            <View style={[s.scene, { height: size + 23 }]}>
              <Image
                accessible={false}
                source={rooms[actor]}
                style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.65 }]}
                resizeMode="cover"
              />
              <View style={s.glow} />
              <View style={{ position: 'absolute', bottom: 9 }}>
                <Mascot who={actor} size={size} motion={success ? 1 : 0} still={still} />
              </View>
              {!compact && (
                <View style={[s.stamp, { backgroundColor: tint }]}>
                  <Icon
                    n={danger ? 'delete' : success ? 'check' : buttons.length ? 'spark' : 'chat'}
                    size={19}
                    color="white"
                    weight={2.2}
                  />
                </View>
              )}
              {canDismiss && (
                <Tap label={t('Close')} onPress={() => choose()} style={s.close}>
                  <Icon n="close" size={20} />
                </Tap>
              )}
            </View>
          )
        )}
        <View style={[s.content, mature && { marginTop: 0, paddingBottom: 12 }]}>
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            style={{ flexShrink: 1, flexGrow: 0 }}
            contentContainerStyle={[s.text, mature && { paddingHorizontal: 18, paddingTop: 12, gap: 12 }]}
          >
            {!pinHeading && !!brands.length && (
              <View style={{ alignSelf: 'center' }}>
                <AppMarks names={brands} size={23} />
              </View>
            )}
            {!pinHeading && (
              <ReviewText
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                font="Round"
                center
                size={heading.length > 54 ? 20 : 25}
              >
                {heading}
              </ReviewText>
            )}
            {dialog.details?.map((row, i) => (
              <View key={i} style={[s.detail, mature && s.reviewRow]}>
                <View style={[s.token, { backgroundColor: row.active ? '#EAE3FF' : '#ECEAF1' }]}>
                  {marksIn(row.label).length ? (
                    <AppMarks names={marksIn(row.label)} />
                  ) : (
                    <Icon n={row.icon} color={row.active ? purple : '#716980'} size={20} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <ReviewText font="Bold" size={15}>
                    {row.label}
                  </ReviewText>
                  <ReviewText selectable color="#625972" size={14}>
                    {row.value}
                  </ReviewText>
                </View>
              </View>
            ))}
            {!!body && (
              <ReviewText
                center={!mature && body.length < 92 && !body.includes('\n')}
                color="#594D70"
                size={mature ? 15 : 16}
                style={{ lineHeight: 22 }}
              >
                {body}
              </ReviewText>
            )}
            {!!dialog.activity?.length && <WorkActivity compact events={dialog.activity} />}
          </ScrollView>
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: maxHeight * 0.48, flexShrink: 0, flexGrow: 0 }}
            contentContainerStyle={[
              s.buttons,
              mature && { paddingTop: 10 },
              sideBySide && { flexDirection: 'row' },
            ]}
          >
            {!buttons.length ? (
              <Tap
                label={success ? t('Close') : t('Done')}
                onPress={() => choose()}
                style={[s.button, s.confirm]}
              >
                <ReviewText font="Bold" size={17} color="white">
                  {success ? t('Close') : t('Done')}
                </ReviewText>
              </Tap>
            ) : (
              (sideBySide ? buttons : [...primary, ...(cancel ? [cancel] : [])]).map(button)
            )}
          </ScrollView>
        </View>
      </Animated.View>
    </View>
  )
}
const s = StyleSheet.create({
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#EBE6F4',
  },
  reviewRow: {
    borderRadius: 15,
    backgroundColor: 'white',
    padding: 11,
    borderColor: '#E9E4F4',
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  dismiss: {
    width: 44,
    height: 44,
    marginEnd: -6,
    borderRadius: 22,
    backgroundColor: '#EFEAF9',
    justifyContent: 'center',
  },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 3 },
  token: { height: 39, width: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  card: {
    backgroundColor: paper,
    width: '100%',
    maxWidth: 410,
    borderRadius: 31,
    overflow: 'hidden',
    elevation: 18,
    shadowColor: '#1F0D4B',
    shadowRadius: 30,
    shadowOpacity: 0.27,
    shadowOffset: { width: 0, height: 12 },
  },
  scene: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#D5C8FC', overflow: 'hidden' },
  glow: {
    position: 'absolute',
    backgroundColor: '#FFFFFF55',
    width: 153,
    height: 153,
    borderRadius: 100,
    top: 8,
  },
  stamp: {
    position: 'absolute',
    bottom: 17,
    start: '50%',
    marginStart: 26,
    borderWidth: 3,
    borderColor: paper,
    borderRadius: 20,
    height: 36,
    width: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  close: {
    position: 'absolute',
    top: 10,
    end: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFFEF',
    justifyContent: 'center',
  },
  content: {
    flexShrink: 1,
    marginTop: -13,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: paper,
    paddingBottom: 20,
  },
  text: { paddingHorizontal: 23, paddingTop: 19, paddingBottom: 6, gap: 9 },
  buttons: { paddingHorizontal: 18, paddingTop: 14, gap: 9 },
  button: {
    minHeight: 51,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
  },
  confirm: { backgroundColor: purple, borderBottomColor: '#5231B1' },
  destructive: { backgroundColor: '#B63057', borderBottomColor: '#8F2045' },
  quiet: { backgroundColor: '#EEE9FA', borderBottomColor: '#DFD7F3' },
})
