import { defineSound, ensureReady, setMasterVolume } from '@web-kits/audio'
import { soft, playful } from './audio'
import { icon } from './icons'

const cues = {
  tap: defineSound(soft.tap),
  Zippy: defineSound(playful.select),
  Folio: defineSound(soft.send),
  Inky: defineSound(soft.pop),
  select: defineSound(soft.select),
  expand: defineSound(soft.expand),
  collapse: defineSound(soft.collapse),
  approve: defineSound(soft.success),
  joined: defineSound(playful.success),
  on: defineSound(soft.toggleOn),
}
const key = 'nibloft.soundEffects'
let enabled = true
let speaking = false
let active = false
let generation = 0
try {
  enabled = localStorage.getItem(key) !== 'off'
} catch {
  /* Session-only setting */
}

export function soundEnabled() {
  return enabled
}
export function voiceActive(value) {
  speaking = value
  if (value) quiet()
}
export function quiet() {
  generation++
  if (active) setMasterVolume(0)
}
// Unlock on the form gesture, before waiting for the network response.
export function primeSound() {
  if (enabled) ensureReady().catch(() => {})
}
export async function cue(name) {
  if (!enabled || (speaking && name !== 'tap') || document.hidden || document.querySelector('#film[open]'))
    return
  const token = ++generation
  try {
    const context = await ensureReady()
    if (token !== generation || document.hidden || context.state !== 'running') return
    active = true
    setMasterVolume(0.62)
    cues[name]()
  } catch {
    /* Browsers may disable Web Audio. The action still works. */
  }
}
export function setupSounds() {
  const controls = document.querySelectorAll('[data-sound]')
  const render = () => {
    for (const button of controls) {
      button.setAttribute('aria-pressed', String(enabled))
      button.title = enabled ? 'Mute tap voices and effects' : 'Enable tap voices and effects'
      button.setAttribute('aria-label', 'Tap voices and effects')
      button.innerHTML =
        icon(enabled ? 'VolumeHigh' : 'VolumeMute01') + (button.closest('footer') ? 'Sound effects' : '')
    }
  }
  for (const button of controls) {
    button.hidden = !window.AudioContext
    button.onclick = () => {
      enabled = !enabled
      try {
        localStorage.setItem(key, enabled ? 'on' : 'off')
      } catch {
        /* Keep the page setting */
      }
      render()
      document.dispatchEvent(new Event('soundchange'))
      if (enabled) cue('on')
      else quiet()
    }
  }
  // Let a control's own effect take precedence over the page-wide tap.
  const clicks = new WeakMap()
  document.addEventListener('click', (event) => clicks.set(event, generation), true)
  document.addEventListener('click', (event) => {
    if (clicks.get(event) !== generation || event.button !== 0) return
    const target = event.target
    if (target.closest('[data-sound], .buddy, .hear, nibloft-mascot, [data-move], .duo-play, #film, video'))
      return
    // A label forwards another click to its input.
    if (target.closest('label') && !target.matches('input')) return
    cue('tap')
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) quiet()
  })
  render()
}
