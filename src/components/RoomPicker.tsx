import React, { useEffect, useRef } from 'react'
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSession } from '../hooks/useSession'
import copy from '../data/room-copy.json'
import { Enter } from './Motion'
import { Action, Icon, Sheet, Tap, Txt, ink, purple, rooms, useTheme } from '../ui'

// Keep the loaded illustration behind the incoming one. The mascot's GL
// surface stays mounted while students try different rooms.
function RoomImage({ id, incoming, finish }: { id: number; incoming: boolean; finish: () => void }) {
  const opacity = useRef(new Animated.Value(incoming ? 0 : 1)).current
  const [loaded, ready] = React.useState(false)
  const done = useRef(finish)
  done.current = finish
  useEffect(() => {
    if (!incoming) {
      opacity.setValue(1)
      return
    }
    if (!loaded) return
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    fade.start(({ finished }) => {
      if (finished) done.current()
    })
    return () => fade.stop()
  }, [incoming, loaded, opacity])
  return (
    <Animated.Image
      accessible={false}
      fadeDuration={0}
      onLoad={() => ready(true)}
      source={rooms[id]}
      resizeMode="cover"
      style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity }]}
    />
  )
}

export function RoomBackdrop({
  room,
  compactShade,
}: {
  room: number
  compactShade: Animated.AnimatedInterpolation<number>
}) {
  const { rtl, still } = useTheme()
  const [settled, setSettled] = React.useState(room)
  const active = useRef(room)
  active.current = room
  useEffect(() => {
    if (still) setSettled(room)
  }, [still, room])
  const layers = room === settled || still ? [room] : [settled, room]
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      {layers.map((id) => (
        <RoomImage
          key={id}
          id={id}
          incoming={!still && id !== settled}
          finish={() => {
            if (active.current === id) setSettled(id)
          }}
        />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: compactShade }]}>
        <LinearGradient
          colors={['#0F0A2BE8', '#170E35A8', '#26133312']}
          locations={[0, 0.36, 0.78]}
          start={{ x: rtl ? 1 : 0, y: 0.5 }}
          end={{ x: rtl ? 0 : 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <LinearGradient
        colors={['#120D32B0', '#1D0F3500', '#200F3226']}
        locations={[0, 0.28, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}

type Props = {
  room: number
  lang: number
  compact: boolean
  visible: boolean
  preview: (room?: number) => void
  save: () => void
}

export function RoomPicker({ room, lang, compact, visible, preview, save }: Props) {
  const { t, mature } = useTheme()
  const { pro, open, level, restricted } = useSession()
  const [label, title, ...names] = copy[lang - 1] ?? copy[0]
  names.push('Reef', 'Bloom', 'Aurora')
  const locked = room >= 3 && !pro
  const { width, fontScale } = useWindowDimensions()
  const iconOnly = compact || fontScale > 1.15 || label.length > 6
  return (
    <>
      <Tap
        id="home-room"
        label={title + ' · ' + names[room]}
        expanded={visible}
        onPress={() => preview(room)}
        style={[styles.trigger, { maxWidth: Math.min(132, width * 0.35) }]}
      >
        <Image accessible={false} resizeMethod="resize" source={rooms[room]} style={styles.thumb} />
        {!iconOnly && (
          <Txt
            size={14}
            color="white"
            font="Bold"
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ marginStart: 6, flexShrink: 1 }}
          >
            {label}
          </Txt>
        )}
        <Icon n="down" color="white" size={16} />
      </Tap>
      {visible && (
        <Sheet title={title} preview visible onClose={() => preview()}>
          {[0, ...(level >= 5 && !restricted ? [3] : [])].map((start) => (
            <View key={start} style={styles.choices}>
              {rooms.slice(start, start + 3).map((source, offset) => {
                const i = start + offset
                const selected = room === i
                return (
                  <Tap
                    id={'room-' + i}
                    key={i}
                    onPress={() => preview(i)}
                    label={names[i]}
                    selected={selected}
                    style={{ flex: 1 }}
                  >
                    <View style={{ width: '100%', gap: 8 }}>
                      <View
                        style={[
                          styles.frame,
                          { borderRadius: mature ? 19 : 25, borderColor: selected ? purple : 'transparent' },
                        ]}
                      >
                        {/* Size the slot before mounting an image. Native PNG dimensions
                          must not determine the height of the sheet. */}
                        <View
                          style={{
                            width: '100%',
                            aspectRatio: 1,
                            backgroundColor: ['#E9B375', '#C3D797', '#A998DB'][i % 3],
                            overflow: 'hidden',
                            borderRadius: mature ? 13 : 19,
                          }}
                        >
                          <Image
                            source={source}
                            resizeMethod="resize"
                            accessible={false}
                            fadeDuration={0}
                            style={{ position: 'absolute', width: '100%', height: '100%' }}
                          />
                        </View>
                        {i >= 3 && !pro && (
                          <View
                            style={{
                              position: 'absolute',
                              bottom: 10,
                              start: 10,
                              backgroundColor: '#251745E6',
                              borderRadius: 10,
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                            }}
                          >
                            <Txt size={10} font="Bold" color="#FFE3A0">
                              PRO
                            </Txt>
                          </View>
                        )}
                        {selected && (
                          <Enter kind="swap" style={styles.tick}>
                            <Icon n="check" color="white" weight={2.6} size={16} />
                          </Enter>
                        )}
                      </View>
                      <Txt font="Bold" center color={selected ? purple : ink} size={14}>
                        {names[i]}
                      </Txt>
                    </View>
                  </Tap>
                )
              })}
            </View>
          ))}
          <Action
            id="room-save"
            text={locked ? t('Explore Pro') : t('Save')}
            icon={locked ? 'shine' : 'check'}
            onPress={() => {
              if (locked) {
                preview()
                open('settings')
              } else save()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  trigger: {
    borderWidth: 1,
    borderColor: '#FFFFFF75',
    borderRadius: 24,
    backgroundColor: '#1C143DAB',
    height: 44,
    paddingStart: 5,
    paddingEnd: 7,
    justifyContent: 'center',
  },
  thumb: { height: 30, width: 30, borderRadius: 16, borderColor: '#FFFFFF99', borderWidth: 1 },
  choices: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 12 },
  frame: { padding: 3, borderWidth: 3 },
  tick: {
    position: 'absolute',
    top: 9,
    end: 9,
    backgroundColor: purple,
    width: 26,
    height: 26,
    borderRadius: 14,
    borderColor: 'white',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
