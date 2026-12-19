import React, { useState } from 'react'
import { Horizon } from '../components/Horizon'
import { StepTransition } from '../components/Motion'
import { Options, Progress } from '../components/StageControls'
import { LinearGradient } from 'expo-linear-gradient'
import { Keyboard, TextInput, View, useWindowDimensions } from 'react-native'
import { study, type Question } from '../data/catalog'
import { schoolClass } from '../model'
import { Enter, Icon, ink, line, Mascot, purple, styles as s, sub, Tap, Txt, useTheme } from '../ui'

import { ActivityStatus } from '../components/ActivityStatus'
import { useActivity } from '../hooks/useActivity'
import copy from '../data/activity-copy.json'
import { Flashcards } from '../components/Flashcards'
import type { CompanionFlow as Flow } from '../types'
export function Study({ prefs, update }: Pick<Flow, 'prefs' | 'update'>) {
  const { t } = useTheme()
  const [mode, choose] = useState(prefs.level >= 5 ? 1 : 0)
  const options = [t(prefs.level >= 5 ? 'Your notes' : 'Practice'), copy[prefs.lang - 1][4]]
  return (
    <>
      {prefs.level >= 2 && (
        <Options
          labels={options}
          index={mode}
          choose={(i) => {
            Keyboard.dismiss()
            choose(i)
          }}
        />
      )}
      <StepTransition index={mode} style={{ gap: 13 }}>
        {mode === 1 ? <Flashcards /> : <Lessons prefs={prefs} update={update} />}
      </StepTransition>
    </>
  )
}
function Lessons({ prefs, update }: Pick<Flow, 'prefs' | 'update'>) {
  const notebook = useActivity<Record<string, string>>(
    'nibloft.study.1.' + prefs.level + '.' + prefs.lang,
    {},
  )
  const { data: notes, ready, save } = notebook
  function writeNote(key: string, value: string) {
    save({ ...notes, [key]: value })
  }
  const { t, mature, rtl } = useTheme(),
    { width, fontScale } = useWindowDimensions(),
    [focused, focus] = useState(''),
    [subject, set] = useState(0),
    [answer, pick] = useState(-1),
    [hint, hints] = useState(false)
  const level = prefs.level,
    adult = level >= 5
  const topics = adult ? study.projects[level - 5].map((p) => p[0]) : study.routes[level][3]
  const lesson = adult ? study.projects[level - 5][subject] : null
  const q: Question =
    level >= 1 && !adult
      ? study.schoolTasks[schoolClass(level, prefs.year)][subject]
      : [
          t('Which group has three stars?'),
          ['1', '2', '3'],
          2,
          t('Nice work!'),
          t('Read the clue aloud, then let your child choose.'),
        ]
  const id = (field: string) => level + '-' + subject + '-' + field
  const completed = lesson?.[4].filter((item) => notes[id(item)]?.trim()).length || 0
  const correct = answer === q[2]
  const labels = topics.map((topic) => t(topic))
  const slot = (Math.min(width, 610) - 50) / labels.length - 6
  const compact = labels.some(
    (text) =>
      Math.max(text.length / 1.9, ...text.split(/\s+/).map((word) => word.length)) *
        7.6 *
        Math.min(1.45, fontScale) >
      slot,
  )
  function clear() {
    Keyboard.dismiss()
    focus('')
    pick(-1)
    hints(false)
  }
  function changeTopic(i: number) {
    if (subject === i) return
    set(i)
    clear()
  }
  return (
    <>
      {level > 0 && !adult && (
        <View style={{ gap: 7 }}>
          <Txt color={sub} font="Bold" size={13}>
            {t(study.routes[level][0])}
          </Txt>
          <Options
            labels={study.classes[level]}
            index={prefs.year}
            choose={(year) => {
              if (year !== prefs.year) {
                update({ year })
                clear()
              }
            }}
          />
        </View>
      )}
      {level > 0 &&
        (compact ? (
          <View style={s.chips}>
            {labels.map((label, i) => (
              <Tap
                key={i}
                selected={i === subject}
                style={[
                  s.chip,
                  {
                    minHeight: 44,
                    justifyContent: 'center',
                    maxWidth: '100%',
                    backgroundColor: i === subject ? purple : 'white',
                  },
                ]}
                onPress={() => changeTopic(i)}
              >
                <Txt size={14} font="Bold" style={{ flexShrink: 1 }} color={subject === i ? 'white' : ink}>
                  {label}
                </Txt>
              </Tap>
            ))}
          </View>
        ) : (
          <Options labels={labels} index={subject} choose={changeTopic} />
        ))}
      <Enter key={subject + '-' + prefs.year} style={{ gap: 12 }}>
        <LinearGradient
          colors={mature ? ['#272249', '#504585'] : ['#FFEDBC', '#FFE3D5', '#E6E1FF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ overflow: 'hidden', borderRadius: mature ? 22 : 30, padding: mature ? 18 : 14, gap: 12 }}
        >
          {mature && <Horizon who={prefs.who} shaded />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
                <Icon n={adult ? 'bookmark' : 'book'} size={17} color={mature ? '#FFE2A1' : '#714319'} />
                <Txt size={14} font="Bold" color={mature ? '#FFE2A1' : '#714319'} style={{ flex: 1 }}>
                  {adult ? t(study.routes[level][0]) : labels[subject]}
                </Txt>
                {lesson && (
                  <Txt size={14} color="white" font="Bold">
                    {completed} / {lesson[4].length}
                  </Txt>
                )}
              </View>
              <Txt color={mature ? 'white' : ink} font="Round" size={lesson ? 23 : mature ? 19 : 22}>
                {t(lesson ? lesson[2] : q[0])}
              </Txt>
              {lesson && (
                <Txt color="#F8F6FF" size={15}>
                  {t(lesson[3])}
                </Txt>
              )}
            </View>
            {!mature && (
              <Mascot
                who={prefs.who}
                size={width < 360 ? 78 : 95}
                motion={correct ? 4 : 2}
                beat={answer + 1}
              />
            )}
          </View>
          {lesson && <Progress count={completed} total={lesson[4].length} light />}
        </LinearGradient>
        {!!lesson && (
          <>
            <ActivityStatus state={notebook} />
            {completed > 0 && !notebook.saving && !notebook.failed && (
              <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
                <Icon n="check" color="#08765E" size={16} />
                <Txt size={13} color="#08765E" style={{ flexShrink: 1 }}>
                  {copy[prefs.lang - 1][9]} · {t('Remember on this device')}
                </Txt>
              </View>
            )}
          </>
        )}
        {lesson
          ? lesson[4].map((item, i) => {
              const key = id(item),
                filled = !!notes[key]?.trim()
              return (
                <View key={key} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={{
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: filled ? '#D8F6EB' : '#EDE8FF',
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                      }}
                    >
                      {filled ? (
                        <Icon n="check" color="#08765E" size={16} />
                      ) : (
                        <Txt color={purple} size={13} font="Bold">
                          {i + 1}
                        </Txt>
                      )}
                    </View>
                    <Txt style={{ flex: 1 }} size={15} font="Bold">
                      {t(item)}
                    </Txt>
                  </View>
                  <TextInput
                    multiline
                    textAlignVertical="top"
                    editable={ready}
                    maxLength={4000}
                    accessibilityLabel={t(item)}
                    value={notes[key] || ''}
                    onFocus={() => focus(key)}
                    onBlur={() => focus('')}
                    onChangeText={(v) => writeNote(key, v)}
                    style={[
                      s.input,
                      {
                        flex: 0,
                        textAlign: rtl ? 'right' : 'left',
                        minHeight: 80,
                        maxHeight: 220,
                        backgroundColor: 'white',
                        padding: 12,
                        borderWidth: 1.5,
                        borderColor: focused === key ? purple : line,
                        borderRadius: 16,
                      },
                    ]}
                  />
                </View>
              )
            })
          : q[1].map((x, i) => {
              const selected = answer === i
              const color = correct ? '#08765E' : '#9B4E19'
              return (
                <Tap
                  key={i}
                  selected={selected}
                  label={level ? t(x) : String(i + 1)}
                  onPress={() => pick(i)}
                  style={{
                    padding: 13,
                    minHeight: mature ? 58 : 68,
                    justifyContent: 'center',
                    backgroundColor: selected ? (correct ? '#E3FBF1' : '#FFF2DF') : 'white',
                    borderRadius: mature ? 18 : 24,
                    borderWidth: 1.5,
                    borderColor: selected ? color : line,
                  }}
                >
                  {level ? (
                    <>
                      <View
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginEnd: 12,
                          borderWidth: 2,
                          borderColor: selected ? color : '#CAC2DD',
                        }}
                      >
                        {selected && (
                          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
                        )}
                      </View>
                      <Txt font="Bold" size={mature ? 16 : 19} style={{ flex: 1 }}>
                        {t(x)}
                      </Txt>
                    </>
                  ) : (
                    <View style={{ flex: 1, flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
                      {Array.from({ length: i + 1 }, (_, j) => (
                        <Icon key={j} n="star" color="#9D5D0B" fill="#FFCF58" size={34} />
                      ))}
                    </View>
                  )}
                  {selected && (
                    <Enter>
                      <Icon n={correct ? 'check' : 'refresh'} color={color} />
                    </Enter>
                  )}
                </Tap>
              )
            })}
        {!lesson && answer >= 0 && (
          <Enter key={answer}>
            <Txt accessibilityLiveRegion="polite" font="Bold" color={correct ? '#08765E' : '#9B4E19'}>
              {correct ? t(q[3]) : t('Try again')}
            </Txt>
          </Enter>
        )}
        {lesson && completed === lesson[4].length && (
          <Enter>
            <Txt color="#08765E" font="Bold">
              {t(lesson[6])}
            </Txt>
          </Enter>
        )}
        <View style={{ backgroundColor: '#EFEAFF', borderRadius: mature ? 16 : 22 }}>
          <Tap expanded={hint} onPress={() => hints(!hint)} style={{ padding: 14 }}>
            <Icon n="spark" color={purple} size={20} />
            <Txt style={{ flex: 1, marginHorizontal: 10 }} font="Bold" size={15} color={purple}>
              {t('Show hint')}
            </Txt>
            <Icon n={hint ? 'close' : 'down'} color={purple} size={18} />
          </Tap>
          {hint && (
            <Enter style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
              <Txt>{t(lesson ? lesson[5] : q[4])}</Txt>
            </Enter>
          )}
        </View>
      </Enter>
    </>
  )
}
