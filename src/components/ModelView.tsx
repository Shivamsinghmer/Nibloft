import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import * as Haptics from 'expo-haptics'
import { Asset } from 'expo-asset'
import { File } from 'expo-file-system'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AppState, PanResponder, StyleSheet, View } from 'react-native'
import { createStage } from '../three/stage'
const assets = [
  require('../../assets/models/Zippy.glb'),
  require('../../assets/models/Folio.glb'),
  require('../../assets/models/Inky.glb'),
]
type Props = {
  who: number
  size: number
  beat: number
  motion: number
  still: boolean
  controls?: { label: string; tap: () => void; hold?: () => void }
  children: React.ReactNode
}
export function ModelView({ who, size, beat, motion, still, controls, children }: Props) {
  const [ready, setReady] = useState(false)
  const [failed, fail] = useState(false)
  const camera = useRef({ yaw: -0.11, pitch: 0, dragging: false, speed: 0, dirty: true }).current
  const actions = useRef(controls)
  actions.current = controls
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const anim = useRef({ still, motion, action: 0 }).current
  const frame = useRef(0)
  const alive = useRef(true)
  const active = useRef(true)
  useEffect(() => {
    anim.still = still
    anim.motion = motion
    anim.action = beat || motion ? Date.now() : 0
    camera.dirty = true
  }, [beat, motion, still, anim, camera])
  useEffect(() => {
    alive.current = true
    const sub = AppState.addEventListener('change', (s) => {
      active.current = s === 'active'
      camera.dirty = true
    })
    return () => {
      sub.remove()
      alive.current = false
      clearTimeout(timer.current)
      cancelAnimationFrame(frame.current)
    }
  }, [camera])
  const pan = useMemo(() => {
    let x = 0,
      y = 0,
      moved = false,
      held = false
    function move(dx: number, dy: number) {
      if (!moved && Math.hypot(dx, dy) < 6) return
      clearTimeout(timer.current)
      moved = true
      camera.yaw = x + (dx * 2 * Math.PI) / size
      camera.pitch = Math.max(-0.55, Math.min(0.55, y + (dy * 1.88) / size))
      camera.dirty = true
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        clearTimeout(timer.current)
        x = camera.yaw
        y = camera.pitch
        camera.dragging = true
        camera.speed = 0
        moved = false
        held = false
        if (actions.current?.hold)
          timer.current = setTimeout(() => {
            if (!moved && alive.current) {
              held = true
              actions.current?.hold?.()
            }
          }, 620)
      },
      onPanResponderMove: (_, g) => move(g.dx, g.dy),
      onPanResponderTerminationRequest: () => !moved,
      onPanResponderRelease: (_, g) => {
        clearTimeout(timer.current)
        camera.dragging = false
        if (!moved && !held) {
          if (actions.current) void Haptics.selectionAsync().catch(() => {})
          actions.current?.tap()
          anim.action = Date.now()
        } else if (moved && !anim.still) {
          camera.speed = Math.max(-0.005, Math.min(0.005, g.vx * 0.002))
        }
      },
      onPanResponderTerminate: () => {
        clearTimeout(timer.current)
        camera.dragging = false
        camera.speed = 0
      },
    })
  }, [camera, anim, size])
  async function start(gl: ExpoWebGLRenderingContext) {
    try {
      const asset = await Asset.fromModule(assets[who]).downloadAsync()
      if (!alive.current || !asset.localUri) return
      const bytes = await new File(asset.localUri).bytes()
      if (!alive.current) return
      const draw = createStage(gl, bytes, who)
      let last = 0,
        first = true
      function loop() {
        if (!alive.current) return
        const now = Date.now()
        const dt = Math.min(75, now - last)
        if (active.current && (camera.dirty || (!anim.still && dt >= 32))) {
          if (!camera.dragging && !anim.still) {
            camera.yaw += camera.speed * dt
            camera.speed *= Math.exp(-dt / 190)
          }
          last = now
          camera.dirty = false
          try {
            draw(
              anim.still ? 0 : (now % 1000000) / 1000,
              camera.yaw,
              camera.pitch,
              anim.still ? 0 : Math.min(1, (now - anim.action) / 870),
              anim.motion,
            )
            if (first) {
              setReady(true)
              first = false
            }
          } catch {
            fail(true)
            return
          }
        }
        frame.current = requestAnimationFrame(loop)
      }
      loop()
    } catch {
      if (alive.current) fail(true)
    }
  }
  return (
    <View
      style={{ width: size, height: size }}
      collapsable={false}
      accessible={!!controls}
      accessibilityLabel={controls?.label}
      accessibilityRole={controls ? 'button' : undefined}
      onAccessibilityTap={controls?.tap}
      accessibilityActions={controls?.hold ? [{ name: 'longpress' }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress') controls?.hold?.()
      }}
      {...pan.panHandlers}
    >
      {(!ready || failed) && children}
      {ready && !failed && (
        <Svg
          width={size}
          height={size * 0.122}
          style={{ position: 'absolute', bottom: size * 0.057 }}
          pointerEvents="none"
          viewBox="0 0 300 36"
        >
          <Defs>
            <RadialGradient id="contact" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#291543" stopOpacity=".46" />
              <Stop offset="1" stopColor="#291543" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="150" cy="18" rx="96" ry="16" fill="url(#contact)" />
        </Svg>
      )}
      {!failed && <GLView pointerEvents="none" style={StyleSheet.absoluteFill} onContextCreate={start} />}
    </View>
  )
}
