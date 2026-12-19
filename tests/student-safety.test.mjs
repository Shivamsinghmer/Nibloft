import test from 'node:test'
import assert from 'node:assert/strict'
import { underageDisclosure, privateNote } from '../supabase/functions/_shared/guardrails.ts'
test('first-person age disclosures stay out of saved notes across languages', () => {
  for (const line of [
    'I am 14 years old.',
    'मैं १४ साल का हूँ।',
    'Main 14 saal ka hoon.',
    'Tengo 14 años.',
    'Ich bin 14 Jahre alt.',
    'J’ai 14 ans.',
    'Ho 14 anni.',
    'Eu tenho 14 anos.',
    'Ik ben 14 jaar oud.',
    'Mam 14 lat.',
    'Saya berusia 14 tahun.',
    'Saya berumur 14 tahun.',
  ]) {
    assert.ok(underageDisclosure(line), line)
    assert.ok(privateNote(line), line)
    assert.equal(underageDisclosure(line.replace(/14|१४/g, '18')), false, line)
  }
  for (const line of [
    'Tengo 14 tareas',
    'Ich habe 14 Bücher',
    'J’ai 14 questions',
    'My brother is 14 years old',
    'I am 140 years old',
    'She is 14.',
    'Ha 14 anni di esperienza',
  ])
    assert.equal(underageDisclosure(line), false, line)
})
test('each selectable locale has a numeric first-person age regression case', () => {
  const disclosures = [
    'I am 14 years old',
    'मैं १४ वर्ष का हूँ',
    'Main 14 saal ka hoon',
    'আমি ১৪ বছর',
    'હું ૧૪ વર્ષનો',
    'ನನಗೆ ೧೪ ವರ್ಷ',
    'എനിക്ക് ൧൪ വയസ്സാണ്',
    'मी १४ वर्षांचा आहे',
    'ମୋ ବୟସ ୧୪ ବର୍ଷ',
    'ਮੇਰੀ ਉਮਰ ੧੪ ਸਾਲ ਹੈ',
    'எனக்கு ௧௪ வயது',
    'నాకు ౧౪ ఏళ్లు',
    'Tengo 14 años',
    'J’ai 14 ans',
    'Eu tenho 14 anos',
    'Ich bin 14 Jahre alt',
    'Ho 14 anni',
    'Ik ben 14 jaar',
    'Mam 14 lat',
    'Мне 14 лет',
    'Мені 14 років',
    'Ben 14 yaşındayım',
    'عمري ١٤ سنة',
    'אני בת 14',
    'من ۱۴ ساله هستم',
    'میری عمر ۱۴ سال ہے',
    '我今年14岁',
    '私は１４歳です',
    '저는 14살입니다',
    'Saya berusia 14 tahun',
    'ฉันอายุ ๑๔ ปี',
    'Tôi 14 tuổi',
    'Ako ay 14 taong gulang',
    'Nina miaka 14',
    'Saya berumur 14 tahun',
    'Είμαι 14 χρονών',
  ]
  assert.equal(disclosures.length, 36)
  for (const sample of disclosures) {
    assert.equal(underageDisclosure(sample), true, sample)
    assert.equal(privateNote(sample), true, sample)
    assert.equal(underageDisclosure(sample.replace(/\p{Nd}+/gu, '18')), false, sample)
  }
})
