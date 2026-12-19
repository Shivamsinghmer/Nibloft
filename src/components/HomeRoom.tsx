import React, { useRef, useState } from 'react'
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, Tap, Txt, styles as s, useTheme } from '../ui'
import { homeLayout, homeStop } from '../services/homeLayout'
import { duration } from '../services/motion'
import { RoomVisitor } from './RoomVisitor'
import { RoomBackdrop } from './RoomPicker'

type Props = {
  beat: number
  checkIn: () => void
  chat: () => void
  previewing: boolean
  room: number
  top: React.ReactNode
  bubble: React.ReactNode
  companion: React.ReactNode
  greeting: React.ReactNode
  children: React.ReactNode
  compact: number
  canvas: number
}

export function HomeRoom({
  previewing,
  beat,
  checkIn,
  chat,
  room,
  top,
  bubble,
  companion,
  greeting,
  children,
  compact,
  canvas,
}: Props) {
  const [visitor, setVisitor] = useState(0)
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const { still, rtl, t } = useTheme()
  const scroll = useRef<ScrollViewHandle>(null)
  const offset = useRef(new Animated.Value(0)).current
  const dragStart = useRef(0)
  const snapFrame = useRef<number | undefined>(undefined)
  function stopSnap() {
    if (snapFrame.current !== undefined) cancelAnimationFrame(snapFrame.current)
    snapFrame.current = undefined
  }
  React.useEffect(() => stopSnap, [])
  const focus = useRef(new Animated.Value(0)).current
  React.useEffect(() => {
    if (still) {
      focus.setValue(previewing ? 1 : 0)
      return
    }
    const animation = Animated.timing(focus, {
      toValue: previewing ? 1 : 0,
      duration: 240,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [previewing, still, focus])
  const [viewport, measure] = useState(height - 78 - insets.bottom)
  const [bubbleHeight, measureBubble] = useState(125)
  const [header, measureHeader] = useState(insets.top + 64)
  const [dashboard, showDashboard] = useState(false)
  // The room fills the viewport. Mount below-fold rows after the entrance,
  // or immediately on the first drag, shortcut or accessibility action.
  const [mounted, mountDashboard] = useState(still)
  React.useEffect(() => {
    if (mounted || still) return
    const timeout = setTimeout(() => mountDashboard(true), duration.route)
    return () => clearTimeout(timeout)
  }, [mounted, still])
  const { expanded, folded, distance, large, center, shiftX, shiftY, row } = homeLayout(
    width,
    viewport,
    header,
    bubbleHeight,
    compact,
    rtl,
  )
  // Build the native graph only when geometry changes. A scroll should not
  // cross the bridge every frame or reconnect the graph halfway through.
  const track = React.useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: offset } } }], {
        useNativeDriver: true,
      }),
    [offset],
  )
  const motion = React.useMemo(() => {
    const progress = (from: number, to: number, begin = 0, end = 1) =>
      offset.interpolate({
        inputRange: [distance * begin, distance * end],
        outputRange: [from, to],
        extrapolate: 'clamp',
      })
    const lift = Animated.multiply(focus, progress(1, 0))
    const space = Math.max(112, viewport * 0.55 - header)
    const previewSize = Math.min(large, space)
    const landing = still ? 0.49 : 0
    const finish = still ? 0.51 : 1
    return {
      pin: progress(0, distance),
      parallax: progress(0, -distance * 0.38),
      shade: progress(0, 1, 0.2, 0.9),
      heroOpacity: Animated.multiply(progress(1, 0, 0, 0.4), Animated.subtract(1, focus)),
      bubble: progress(0, -20, 0, 0.42),
      greetingOpacity: progress(0, 1, 0.55, 0.97),
      greeting: progress(14, 0, 0.5, 1),
      companion: [
        { translateX: progress(0, shiftX, landing, finish) },
        {
          translateY: Animated.add(
            progress(0, shiftY, landing, finish),
            Animated.multiply(lift, header + space / 2 - center),
          ),
        },
        {
          scale: Animated.add(
            progress(large / canvas, compact / canvas, landing, finish),
            Animated.multiply(lift, (previewSize - large) / canvas),
          ),
        },
      ],
    }
  }, [offset, focus, viewport, header, large, still, distance, shiftX, shiftY, center, canvas, compact])
  const pathWidth = Math.min(width - 96, large * 0.82)
  function jump(open: boolean) {
    if (open) mountDashboard(true)
    showDashboard(open)
    scroll.current?.scrollTo({ y: open ? distance : 0, animated: !still })
  }
  const heroHide = {
    pointerEvents: dashboard ? ('none' as const) : ('auto' as const),
    accessibilityElementsHidden: dashboard,
    importantForAccessibility: dashboard ? ('no-hide-descendants' as const) : ('auto' as const),
  }
  return (
    <Animated.ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: '#211E43' }}
      onLayout={(e) => measure(e.nativeEvent.layout.height)}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      overScrollMode="never"
      bounces={false}
      removeClippedSubviews={false}
      decelerationRate="fast"
      onScrollBeginDrag={(event) => {
        mountDashboard(true)
        stopSnap()
        dragStart.current = event.nativeEvent.contentOffset.y
      }}
      onScrollEndDrag={(event) => {
        const target = homeStop(dragStart.current, event.nativeEvent.contentOffset.y, distance)
        if (target === undefined) {
          showDashboard(event.nativeEvent.contentOffset.y >= distance)
          return
        }
        // Issue the snap after Android has dispatched the native release fling.
        snapFrame.current = requestAnimationFrame(() => jump(target === distance))
      }}
      onMomentumScrollEnd={(event) => {
        const end = event.nativeEvent.contentOffset.y
        if (end > 2 && end < distance - 2) jump(end > distance / 2)
        else showDashboard(end > distance / 2)
      }}
      onScroll={track}
    >
      <Animated.View style={{ height: expanded, transform: [{ translateY: motion.pin }] }}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, !still && { transform: [{ translateY: motion.parallax }] }]}
        >
          <RoomBackdrop room={room} compactShade={motion.shade} />
        </Animated.View>
        <View onLayout={(e) => measureHeader(e.nativeEvent.layout.height)}>{top}</View>
        <Animated.View
          {...heroHide}
          onLayout={(e) => measureBubble(e.nativeEvent.layout.height)}
          style={{
            opacity: motion.heroOpacity,
            transform: still ? undefined : [{ translateY: motion.bubble }],
          }}
        >
          {bubble}
        </Animated.View>
        <Animated.View
          pointerEvents={dashboard ? 'box-none' : 'none'}
          accessibilityElementsHidden={!dashboard}
          importantForAccessibility={dashboard ? 'auto' : 'no-hide-descendants'}
          style={[
            s.wrap,
            {
              position: 'absolute',
              top: header,
              height: row,
              justifyContent: 'center',
              paddingEnd: compact + 18,
              opacity: motion.greetingOpacity,
              transform: still ? undefined : [{ translateY: motion.greeting }],
            },
          ]}
        >
          {greeting}
        </Animated.View>
        {/* Transform one live GL view. Never re-create it or resize its backing texture while scrolling. */}
        <Animated.View
          collapsable={false}
          style={{
            position: 'absolute',
            alignSelf: 'center',
            top: center - canvas / 2,
            width: canvas,
            height: canvas,
            transform: motion.companion,
          }}
        >
          {companion}
        </Animated.View>
        <Animated.View
          {...heroHide}
          style={{
            position: 'absolute',
            top: Math.max(header + bubbleHeight, center - large * 0.47),
            width: 76,
            alignSelf: 'center',
            opacity: motion.heroOpacity,
            transform: [{ translateX: pathWidth * (rtl ? -0.5 : 0.5) }],
          }}
        >
          {!beat && (
            <RoomVisitor
              key={room}
              room={room % 3}
              span={pathWidth}
              height={large}
              react={() => setVisitor((v) => v + 1)}
              beat={visitor}
            />
          )}
        </Animated.View>
        <Animated.View {...heroHide} style={[styles.quick, { opacity: motion.heroOpacity }]}>
          <Tap id="quick-mood" label={t('How are you feeling?')} onPress={checkIn} style={styles.quickButton}>
            <Icon n="smile" color="#FFE297" size={24} />
          </Tap>
          <Tap id="show-dashboard" label={t('Today')} onPress={() => jump(true)} style={styles.more}>
            <Txt
              color="#2A2047"
              font="Bold"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ flexShrink: 1 }}
              size={15}
            >
              {t('Today')}
            </Txt>
            <View style={{ marginStart: 8, transform: [{ rotate: '180deg' }] }}>
              <Icon n="down" size={18} color="#2A2047" />
            </View>
          </Tap>
          <Tap id="quick-chat" label={t('Start chatting')} onPress={chat} style={styles.quickButton}>
            <Icon n="chat" color="#F5EEFF" size={23} />
          </Tap>
        </Animated.View>
      </Animated.View>
      <View
        style={[
          s.paper,
          { marginTop: -18, minHeight: Math.max(0, viewport - folded + 18), paddingBottom: 16 },
        ]}
      >
        <Tap
          id="room-handle"
          onPress={() => jump(!dashboard)}
          label={t(dashboard ? 'Home' : 'Today')}
          style={styles.handle}
        >
          <View style={styles.grip} />
        </Tap>
        {(mounted || still || dashboard) && children}
      </View>
    </Animated.ScrollView>
  )
}
type ScrollViewHandle = import('react-native').ScrollView
const styles = StyleSheet.create({
  quick: {
    position: 'absolute',
    bottom: 26,
    alignSelf: 'center',
    maxWidth: '94%',
    padding: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 34,
    backgroundColor: '#211936E8',
    borderWidth: 1,
    borderColor: '#FFFFFF66',
  },
  quickButton: { width: 48, height: 46, justifyContent: 'center' },
  more: {
    flexShrink: 1,
    minHeight: 46,
    paddingHorizontal: 20,
    justifyContent: 'center',
    backgroundColor: '#FFF9EF',
    borderRadius: 25,
  },
  handle: {
    alignSelf: 'center',
    width: 100,
    height: 44,
    marginBottom: -10,
    marginTop: -5,
    justifyContent: 'center',
  },
  grip: { height: 5, width: 40, borderRadius: 3, backgroundColor: '#CDC3E4' },
})
