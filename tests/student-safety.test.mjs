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
