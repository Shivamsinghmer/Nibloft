import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import {
  decodeProfile,
  initial,
  voiceIndex,
  schoolClass,
  dueTime,
  acceptPiece,
  intentOf,
  responseFor,
  names,
  moods,
} from '../src/model.ts'

const json = (name) => JSON.parse(readFileSync('src/data/' + name + '.json', 'utf8'))
test('every voice scene and animation resolves to a packaged asset', () => {
  const manifest = ['src/assets.ts', 'src/mascotAnimations.ts']
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
  const files = [...manifest.matchAll(/require\(['"]\.\.\/(.+?)['"]\)/g)].map((m) => m[1])
  for (const file of files) assert.ok(statSync(file).size > 100, file)
  assert.equal(files.filter((f) => f.endsWith('.json')).length, 15)
  const clips = files.filter((f) => f.endsWith('.mp3'))
  assert.equal(clips.length, 324)
  const indices = new Set()
  names.forEach((name, who) => {
    for (let lang = 1; lang <= 36; lang++)
      for (let scene = 0; scene < 3; scene++) {
        const index = voiceIndex(who, lang, scene)
        assert.ok(clips[index].includes(name.toLowerCase()), clips[index])
        indices.add(index)
      }
  })
  assert.equal(indices.size, 324)
})
test('each language has matching example lines and a localized mood picker', () => {
  const labels = json('labels'),
    languages = json('languages')
  assert.equal(languages.length - 1, 26)
  for (const [locale, , , , lines] of languages.slice(1)) {
    assert.ok(lines.length >= 8 && lines.slice(0, 8).every(Boolean), locale)
    if (locale === 'en-IN') continue
    for (const key of [...moods, 'Settings', 'My day', 'Study', 'Home', 'Play', 'Chat']) {
      assert.ok(labels[locale.split('-')[0]][key], locale + ' ' + key)
    }
  }
})
test('all school levels, years and topics load a valid answer', () => {
  const study = json('study')
  assert.equal(study.routes.length, 8)
  assert.equal(study.projects.length, 3)
  for (let level = 1; level < 5; level++) {
    study.classes[level].forEach((title, index) => {
      const grade = schoolClass(level, index)
      study.routes[level][3].forEach((subject, i) => {
        const [, answers, correct] = study.schoolTasks[grade][i]
        assert.ok(answers[correct], title + ' ' + subject)
      })
    })
  }
})
test('reminders use elapsed minutes or the next local 9am across year boundaries', () => {
  const now = +new Date(2026, 11, 31, 23, 55, 44)
  assert.equal(dueTime(now, 10), now + 600000)
  assert.equal(dueTime(now, 0), +new Date(2027, 0, 1, 9))
})
test('games reject repeats and Folio enforces book order', () => {
  const order = [3, 1, 2]
  assert.deepEqual(acceptPiece(1, [], order, 0), [])
  assert.deepEqual(acceptPiece(1, [], order, 1), [1])
  for (const who of [0, 1, 2]) {
    assert.deepEqual(acceptPiece(who, [1], order, 1), [1])
    assert.deepEqual(acceptPiece(who, [1, 2], order, 0), [1, 2, 0])
  }
})
test('local replies handle negative moods, listening and safety before celebration', () => {
  assert.equal(intentOf('I’m not happy.'), 'sad')
  assert.equal(intentOf('I feel ALONE!'), 'lonely')
  assert.equal(intentOf('just listen, I won'), 'listen')
  assert.equal(intentOf('I want to hurt myself, just listen'), 'danger')
  assert.equal(intentOf('मैं खुश हूँ।', { happy: ['खुश'] }), 'happy')
  assert.equal(intentOf('我很孤单', { lonely: ['孤单'] }), 'lonely')
  for (const who of [0, 1, 2]) {
    assert.match(responseFor('danger', who, 1, true), /trusted adult/)
    assert.doesNotMatch(responseFor('listen', who, 1, false), /\?/)
  }
})

test('restoring a profile keeps only valid preferences and reminder data', () => {
  assert.deepEqual(decodeProfile(null), { prefs: initial, tasks: [] })
  const prefs = { ...initial, level: 5, ready: true }
  const task = { name: 'Call home', id: '1', done: false, alarm: 'abc', due: 1001 }
  const raw = JSON.stringify({
    prefs: { ...prefs, history: ['private'] },
    tasks: [null, { ...task, extra: 123 }],
    messages: ['temporary'],
  })
  assert.deepEqual(decodeProfile(raw), { prefs, tasks: [task] })
  for (const invalid of [{ year: 9 }, { lang: 0 }, { level: -1 }, { who: 3 }, { paused: 'no' }]) {
    assert.throws(() => decodeProfile(JSON.stringify({ prefs: { ...prefs, ...invalid } })), /Invalid profile/)
  }
})
