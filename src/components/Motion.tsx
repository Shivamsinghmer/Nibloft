import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  Platform,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { duration, placement, transition, type Movement } from '../services/motion'
import { useTheme } from '../theme'

export const glide = Easing.bezier(0.22, 1, 0.36, 1)

// Keep inertia, keyboard handling and nested gestures on the platform scroll view.
export const scrolling: ScrollViewProps = {
  decelerationRate: Platform.OS === 'android' ? 0.989 : 'normal',
  directionalLockEnabled: true,
  alwaysBounceVertical: false,
  overScrollMode: 'auto',
  keyboardShouldPersistTaps: 'handled',
}

type Content = { children: React.ReactNode; style?: StyleProp<ViewStyle> }

// A keyed entrance animates once. Never retain outgoing calls, forms or private sheets.
export function Enter({
  children,
  style,
  kind = 'rise',
  ms = duration.section,
}: Content & { kind?: Movement; ms?: number }) {
  const { still } = useTheme()
  const [initial] = useState<Movement>(() => (still ? 'still' : kind))
  const start = useMemo(() => placement(initial), [initial])
  // Android fades the window. Translate its content without allocating a
  // second full-size texture just for the opening frames.
  const sheet = Platform.OS === 'android' && initial === 'sheet'
  const slide = Platform.OS === 'android' && (initial === 'left' || initial === 'right')

  const progress = useRef(new Animated.Value(start.alpha === 1 ? 1 : 0)).current
  useLayoutEffect(() => {
    if (still || start.alpha === 1) {
      progress.setValue(1)
      return
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: ms,
      easing: glide,
      useNativeDriver: true,
      isInteraction: false,
    })
    anim.start()
    return () => anim.stop()
  }, [progress, still, start, ms])
  const entrance = useMemo(() => {
    if (still || start.alpha === 1) return undefined
    const range = (a: number, b: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [a, b] })
    // Avoid a full-screen alpha layer over a moving GL surface on tab changes.
    if (slide) return { transform: [{ translateX: range(start.x, 0) }] }
    if (sheet) return { transform: [{ translateY: range(start.y, 0) }] }
    return {
      opacity: range(start.alpha, 1),
      transform: [
        ...(start.x ? [{ translateX: range(start.x, 0) }] : []),
        ...(start.y ? [{ translateY: range(start.y, 0) }] : []),
        ...(start.scale !== 1 ? [{ scale: range(start.scale, 1) }] : []),
      ],
    }
  }, [progress, still, start, sheet, slide])
  return <Animated.View style={[style, entrance]}>{children}</Animated.View>
}

export function ScreenTransition({ route, children }: Content & { route: string }) {
  const { rtl } = useTheme()
  const previous = useRef(route)
  const kind = transition(previous.current, route, rtl)
  useLayoutEffect(() => {
    previous.current = route
  }, [route])
  return (
    <Enter key={route} kind={kind} ms={duration.route} style={{ flex: 1 }}>
      {children}
    </Enter>
  )
}

// Direction follows the order of the choices, including when navigating back.
export function StepTransition({ index, children, style }: Content & { index: number }) {
  const { rtl } = useTheme()
  const previous = useRef(index)
  const kind = index === previous.current ? 'still' : index > previous.current !== rtl ? 'right' : 'left'
  useLayoutEffect(() => {
    previous.current = index
  }, [index])
  return (
    <Enter key={index} kind={kind} style={style}>
      {children}
    </Enter>
  )
}

// Scale only the highlight, never its text. Interrupted moves start at the current native value.
export function useSelection(index: number, step: number, dock = false) {
  const { rtl, still } = useTheme()
  const position = useRef(new Animated.Value(Math.max(0, index))).current
  const pulse = useRef(new Animated.Value(1)).current
  const last = useRef(index)
  useLayoutEffect(() => {
    const previous = last.current
    last.current = index
    if (still || previous < 0 || index < 0 || previous === index) {
      position.setValue(Math.max(0, index))
      pulse.setValue(1)
      return
    }
    const ms = dock ? duration.route : duration.section
    pulse.setValue(0)
    const motion = Animated.parallel([
      Animated.timing(position, { toValue: index, duration: ms, easing: glide, useNativeDriver: true }),
      Animated.timing(pulse, {
        toValue: 1,
        duration: ms,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ])
    motion.start()
    return () => motion.stop()
  }, [still, index, dock, position, pulse])
  return useMemo(
    () => [
      { translateX: Animated.multiply(position, rtl ? -step : step) },
      { scaleX: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, dock ? 1.19 : 1.055, 1] }) },
    ],
    [position, rtl, step, pulse, dock],
  )
}

// Offset the new layout back to the old boundary and settle on the new one.
// The real content stays measured at its final size, including native GL surfaces.
export function useBoundary(edge: number, limit: number) {
  const { still } = useTheme()
  const offset = useRef(new Animated.Value(0)).current
  const previous = useRef(edge)
  useLayoutEffect(() => {
    const delta = previous.current - edge
    previous.current = edge
    offset.setValue(still ? 0 : Math.max(-limit, Math.min(limit, delta)))
    if (!delta || still) return
    const anim = Animated.timing(offset, {
      toValue: 0,
      duration: duration.panel,
      easing: glide,
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [edge, limit, offset, still])
  return offset
}
