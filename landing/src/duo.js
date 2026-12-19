import './mascots/index'
import './duo.css'
import samples from './duo-voice.json'
import { atTime, cueMs } from '../../src/services/articulation.ts'
import { loadProps, startReaction, stopReaction, sceneFrame } from './reactions'
import { voiceActive } from './sounds'
import { icon } from './icons'

export function startDuo(stopCrew) {
  const root = document.querySelector('#duo')
  let silence = () => {}
  function stop() {
    stopReaction('duo')
    silence()
  }
  for (const profile of root.querySelectorAll('.duo-profile')) {
    const mascot = profile.querySelector('nibloft-mascot')
    mascot.loadProps = loadProps
    mascot.sceneFrame = sceneFrame
    mascot.onRotate = () => stopReaction('duo')
    const name = mascot.character
    const id = name.toLowerCase()
    const sample = samples[id]
    const cues = Uint8Array.from(atob(sample.cues), (v) => v.charCodeAt(0))
    const button = profile.querySelector('.duo-play')
    const caption = profile.querySelector('.duo-caption')
    const label = button.querySelector('.duo-play-label')
    const time = button.querySelector('.duo-time')
    const wave = button.querySelector('.duo-wave')
    const badge = button.querySelector('.duo-play-icon')
    const line = profile.querySelector('.duo-line')
    const sync = () => mascot.toggleAttribute('paused', document.documentElement.classList.contains('paused'))
    sync()
    document.addEventListener('motionchange', sync)
    for (let i = 0; i < 25; i++) {
      const bar = document.createElement('i')
      const slice = cues.slice(Math.floor((i * cues.length) / 25), Math.ceil(((i + 1) * cues.length) / 25))
      const level = slice.reduce((n, c) => n + (c >> 4), 0) / slice.length
      bar.style.height = 5 + level * 2 + 'px'
      wave.append(bar)
    }
    const bars = Array.from(wave.children)
    const duration = (cues.length * cueMs) / 1000
    const length = Math.round(duration)
    const stamp = (t) => '0:' + String(t).padStart(2, '0')
    time.textContent = stamp(length)
    let sound, frame
    function end(error = false) {
      if (!sound) return
      const clip = sound
      sound = undefined
      clip.pause()
      cancelAnimationFrame(frame)
      voiceActive(false)
      mascot.voiceFrame = undefined
      mascot.reset()
      bars.forEach((bar) => bar.classList.remove('lit'))
      button.setAttribute('aria-pressed', 'false')
      badge.innerHTML = icon('Play')
      label.textContent = 'Hear ' + name
      caption.textContent = error ? 'Couldn’t play the sample. Tap to retry.' : ''
      time.textContent = stamp(length)
      silence = () => {}
    }
    button.onclick = () => {
      if (sound) return end()
      stopCrew()
      stop()
      line.textContent = ''
      const clip = new Audio('/' + id + '-hello.wav?v=4')
      sound = clip
      silence = end
      voiceActive(true)
      button.setAttribute('aria-pressed', 'true')
      badge.innerHTML = icon('Pause')
      label.textContent = 'Stop'
      caption.textContent = sample.text
      clip.onended = () => {
        if (clip === sound) end()
      }
      clip.onerror = () => {
        if (clip === sound) end(true)
      }
      clip.onplaying = () => {
        if (clip !== sound) return
        mascot.play('talk')
        mascot.voiceFrame = () => atTime(cues, clip.currentTime * 1000)
        function tick() {
          if (sound !== clip) return
          const t = clip.currentTime
          const progress = Math.min(
            1,
            t / (Number.isFinite(clip.duration) && clip.duration > 0 ? clip.duration : duration),
          )
          bars.forEach((bar, i) => bar.classList.toggle('lit', i < Math.ceil(progress * bars.length)))
          const next = stamp(Math.floor(t))
          if (time.textContent !== next) time.textContent = next
          frame = requestAnimationFrame(tick)
        }
        cancelAnimationFrame(frame)
        tick()
      }
      clip.play().catch(() => {
        if (sound === clip) end(true)
      })
    }
    profile.querySelector('[data-move]').onclick = () => mascot.play('special')
    mascot.addEventListener('mascotaction', ({ detail: { action } }) => {
      if (action !== 'special') return
      stopCrew()
      stop()
      mascot.reset()
      startReaction('duo', mascot.index, mascot, line)
    })
  }
  for (const b of document.querySelectorAll('.hear,.act,.buddy')) b.addEventListener('click', stop, true)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  window.addEventListener('pagehide', stop)
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) stop()
  }).observe(root)
  return stop
}
