import React, { useState } from 'react'
import { TextInput, View } from 'react-native'
import { study, type Question } from '../data/catalog'
import { schoolClass } from '../model'
import { Action, Icon, ink, purple, Row, styles as s, sub, Tap, Txt, useTheme } from '../ui'

import type { CompanionFlow as Flow } from '../types'
export function Study({
  prefs,
  update,
  notes,
  writeNote,
}: Pick<Flow, 'prefs' | 'update'> & {
  notes: Record<string, string>
  writeNote: (key: string, text: string) => void
}) {
  const { t } = useTheme(),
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
  function clear() {
    pick(-1)
    hints(false)
  }
  return (
    <>
      {level > 0 && !adult && (
        <View style={s.chips}>
          {study.classes[level].map((n, i) => (
            <Tap
              key={n}
              style={[s.chip, prefs.year === i && { backgroundColor: purple }]}
              onPress={() => {
                update({ year: i })
                clear()
              }}
            >
              <Txt color={prefs.year === i ? 'white' : ink} font="Bold">
                {n}
              </Txt>
            </Tap>
          ))}
        </View>
      )}
      {level > 0 && (
        <View style={s.chips}>
          {topics.map((topic, i) => (
            <Tap
              key={topic}
              style={[s.chip, subject === i && { backgroundColor: purple }]}
              onPress={() => {
                set(i)
                clear()
              }}
            >
              <Txt font="Bold" color={subject === i ? 'white' : ink} size={14}>
                {t(topic)}
              </Txt>
            </Tap>
          ))}
        </View>
      )}
      <View style={s.card}>
        <Txt font="Round" size={22}>
          {t(lesson ? lesson[2] : q[0])}
        </Txt>
        {lesson ? (
          <>
            <Txt color={sub}>{t(lesson[3])}</Txt>
            {lesson[4].map((item) => (
              <TextInput
                multiline
                key={item}
                accessibilityLabel={t(item)}
                value={notes[level + '-' + subject + '-' + item] || ''}
                onChangeText={(v) => writeNote(level + '-' + subject + '-' + item, v)}
                placeholderTextColor={sub}
                style={[s.input, { flex: 0, backgroundColor: '#F6F2FE', borderRadius: 17 }]}
                placeholder={t(item)}
              />
            ))}
          </>
        ) : (
          q[1].map((x: string, i: number) => (
            <Row
              key={i}
              title={level ? t(x) : ''}
              lead={
                level ? undefined : (
                  <View style={s.between}>
                    {Array.from({ length: i + 1 }, (_, j) => (
                      <Icon key={j} n="star" color="#A26216" fill="#FFCF58" size={31} />
                    ))}
                  </View>
                )
              }
              onPress={() => pick(i)}
              chosen={answer === i}
            />
          ))
        )}
        {!lesson && answer >= 0 && (
          <Txt font="Bold" color={answer === q[2] ? '#087661' : purple}>
            {answer === q[2] ? t(q[3]) : t('Try again')}
          </Txt>
        )}
        {hint ? (
          <Txt color={sub}>{t(lesson ? lesson[5] : q[4])}</Txt>
        ) : (
          <Action soft icon="spark" text={t('Show hint')} onPress={() => hints(true)} />
        )}
      </View>
    </>
  )
}
