import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import * as Haptics from 'expo-haptics'
import { Asset } from 'expo-asset'
import { File } from 'expo-file-system'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, PanResponder, StyleSheet, View } from 'react-native'
import { SceneCovered } from '../theme'
import { voiceFrame } from '../services/articulation'
import { reactionPose, type ModelControls } from '../three/homeReactions'
import { createStage, unpackModel } from '../three/stage'
const assets = [
  require('../../assets/models/Zippy.glb'),
  require('../../assets/models/Folio.glb'),
  require('../../assets/models/Inky.glb'),
  require('../../assets/models/Lumi.glb'),
  require('../../assets/models/Dash.glb'),
]
const props = [
  require('../../assets/models/ZippyProps.glb'),
  require('../../assets/models/FolioProps.glb'),
  require('../../assets/models/InkyProps.glb'),
  require('../../assets/models/LumiProps.glb'),
  require('../../assets/models/DashProps.glb'),
]
const posters = [
  require('../../assets/previews/zippy.png'),
  require('../../assets/previews/folio.png'),
  require('../../assets/previews/inky.png'),
]
export function Portrait({ who, size }: { who: number; size: number }) {
  return (
    <Image accessible={false} fadeDuration={0} source={posters[who]} style={{ width: size, height: size }} />
  )
}
async function readModel(who: number, source = assets) {
  const asset = await Asset.fromModule(source[who]).downloadAsync()
  if (!asset.localUri) throw Error('Missing local mascot')
  return unpackModel(await new File(asset.localUri).bytes())
}

// One companion at a time, shared across Home, Chat and Call. A failed
// read must never poison the next attempt.
let cached: { who: number; load: ReturnType<typeof readModel> } | undefined
function loadModel(who: number) {
  if (cached?.who === who) return cached.load
  const load = readModel(who)
  cached = { who, load }
  load.catch(() => {
    if (cached?.load === load) cached = undefined
  })
  return load
}
type Props = {
  who: number
  size: number
  beat: number
  motion: number
  still: boolean
  controls?: ModelControls
  children: React.ReactNode
}
export function ModelView({ who, size, beat, motion, still, controls, children }: Props) {
  const covered = React.useContext(SceneCovered)
  const suspended = useRef(covered)
  React.useLayoutEffect(() => {
    suspended.current = covered
  }, [covered])
  const [ready, setReady] = useState(false)
  const [failed, fail] = useState(false)
  const camera = useRef({ yaw: 0, pitch: 0, dragging: false, speed: 0, dirty: true, returnAt: 0 }).current
  const actions = useRef(controls)
  actions.current = controls
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const anim = useRef({ still, motion, action: 0, touched: 0, home: false }).current
  const surface = useRef<ReturnType<typeof createStage> | undefined>(undefined)
  const frame = useRef(0)
  const alive = useRef(true)
  const active = useRef(true)
  useEffect(() => {
    anim.still = still
    anim.motion = motion
    anim.action = beat || motion ? Date.now() : 0
    camera.dirty = true
    if (!camera.dragging) anim.home = true
  }, [beat, motion, still, anim, camera])
  React.useLayoutEffect(() => {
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
      surface.current?.dispose()
      surface.current = undefined
    }
  }, [camera])
  const pan = useMemo(() => {
    let x = 0,
      y = 0,
      scrolling = false,
      moved = false,
      held = false
    function move(dx: number, dy: number) {
      if (!moved && Math.hypot(dx, dy) < 6) return
      clearTimeout(timer.current)
      if (!moved && actions.current?.verticalScroll && Math.abs(dy) > Math.abs(dx) * 1.2) scrolling = true
      if (scrolling) return
      moved = true
      anim.action = 0
      camera.yaw = x + (dx * 2 * Math.PI) / size
      camera.pitch = Math.max(-0.55, Math.min(0.55, y + (dy * 1.88) / size))
      camera.dirty = true
    }
    return PanResponder.create({
      onShouldBlockNativeResponder: () => !actions.current?.verticalScroll,
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        clearTimeout(timer.current)
        x = camera.yaw
        y = camera.pitch
        anim.home = false
        camera.returnAt = 0
        camera.dragging = true
        camera.speed = 0
        moved = false
        scrolling = false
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
      onPanResponderRelease: (e, g) => {
        clearTimeout(timer.current)
        camera.dragging = false
        if (scrolling) {
          anim.home = true
          return
        }
        if (!moved && !held) {
          if (actions.current) void Haptics.selectionAsync().catch(() => {})
          actions.current?.tap(e.nativeEvent.locationX / size, e.nativeEvent.locationY / size)
          anim.touched = anim.action = Date.now()
          anim.home = true
          if (anim.still) {
            camera.yaw = camera.pitch = 0
            camera.dirty = true
          }
        } else if (!anim.still) {
          camera.returnAt = Date.now() + 1700
          if (moved) camera.speed = Math.max(-0.005, Math.min(0.005, g.vx * 0.002))
        }
      },
      onPanResponderTerminate: () => {
        clearTimeout(timer.current)
        camera.dragging = false
        anim.home = true
        camera.speed = 0
      },
    })
  }, [camera, anim, size])
  async function start(gl: ExpoWebGLRenderingContext) {
    try {
      const [model, kit] = await Promise.all([
        loadModel(who),
        actions.current?.verticalScroll ? readModel(who, props).catch(() => undefined) : undefined,
      ])
      if (!alive.current) return
      const draw = createStage(gl, model, who, kit)
      surface.current = draw
      let last = 0,
        first = true,
        voiced = false
      function loop() {
        if (!alive.current) return
        const now = Date.now()
        const dt = Math.min(75, now - last)
        if (active.current && (first || !suspended.current) && (camera.dirty || (!anim.still && dt >= 32))) {
          const voice = anim.still ? undefined : voiceFrame(who, now)
          const activeVoice = !!voice && 'motion' in voice && !voice.reaction
          if (activeVoice && !voiced && !camera.dragging) anim.home = true
          voiced = activeVoice
          if (!camera.dragging && !anim.still) {
            if (camera.returnAt && now >= camera.returnAt) anim.home = true
            if (anim.home) {
              camera.returnAt = 0
              camera.speed = 0
              const delta = Math.atan2(Math.sin(camera.yaw), Math.cos(camera.yaw))
              const ease = 1 - Math.exp(-dt / 114)
              camera.yaw -= delta * ease
              camera.pitch *= 1 - ease
              if (Math.abs(delta) + Math.abs(camera.pitch) < 0.008) {
                camera.yaw = camera.pitch = 0
                anim.home = false
              }
            }
            camera.yaw += camera.speed * dt
            camera.speed *= Math.exp(-dt / 190)
          }
          last = now
          camera.dirty = false
          try {
            const reaction = actions.current?.reaction
            const pose =
              reaction && !anim.still && !activeVoice && !camera.dragging
                ? reactionPose(who, reaction, now - anim.action)
                : undefined
            draw(
              anim.still ? 0 : (now % 1000000) / 1000,
              camera.yaw + (pose?.yaw ?? 0),
              camera.pitch + (pose?.pitch ?? 0),
              reaction ? 1 : anim.still ? 0 : Math.min(1, (now - anim.action) / 870),
              anim.motion,
              voice,
              reaction || anim.still || activeVoice ? 1 : Math.min(1, (now - anim.touched) / 1100),
              pose,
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
      onAccessibilityTap={controls ? () => controls.tap() : undefined}
      accessibilityActions={controls?.hold ? [{ name: 'longpress' }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress') controls?.hold?.()
      }}
      {...pan.panHandlers}
    >
      {/* Mount the animated fallback only if the GL renderer actually fails. */}
      {failed || (!ready && who >= 3) ? children : !ready && <Portrait who={who} size={size} />}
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
      {!failed && (
        <GLView
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]}
          onContextCreate={start}
        />
      )}
    </View>
  )
}
