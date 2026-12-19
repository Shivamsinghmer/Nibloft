import { ensureReady } from '@web-kits/audio'
import {
  createReactionCycle,
  reactionDelay,
  reactionLine,
  reactionPose,
  showDuration,
} from '../../src/three/homeReactions.ts'
import { atTime, analyzeVoice } from '../../src/services/articulation.ts'
import { unpackModel } from '../../src/three/stage.ts'
import { soundEnabled, voiceActive } from './sounds'

// URL imports emit hashed files. Audio bytes are fetched only on a user gesture.
const sounds = import.meta.glob('../../assets/voice/home/*.wav', {
  eager: true,
  query: '?url',
  import: 'default',
})
const models = import.meta.glob('../../assets/models/*Props.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const next = createReactionCycle()
const languages = { en: 'English', hi: 'हिन्दी' }
let language = 'en'
let current
export async function loadProps(name, signal) {
  try {
    const res = await fetch(models['../../assets/models/' + name + 'Props.glb'], { signal })
    if (res.ok) return unpackModel(new Uint8Array(await res.arrayBuffer()))
  } catch {
    /* A missing accessory must not hide the companion. */
  }
  return []
}

export function setupReactions() {
  const controls = document.querySelectorAll('[data-tongue]')
  function render() {
    const other = language === 'en' ? 'hi' : 'en'
    for (const button of controls) {
      button.textContent = language === 'en' ? 'EN' : 'हिं'
      button.title = 'Tap voices · ' + languages[language] + '. Switch to ' + languages[other]
      button.setAttribute('aria-label', button.title)
      button.lang = language
    }
  }
  try {
    if (localStorage.getItem('nibloft.tapLanguage') === 'hi') language = 'hi'
  } catch {}
  for (const button of controls)
    button.onclick = () => {
      stopReaction()
      language = language === 'en' ? 'hi' : 'en'
      try {
        localStorage.setItem('nibloft.tapLanguage', language)
      } catch {}
      render()
    }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopReaction()
  })
  window.addEventListener('pagehide', () => stopReaction())
  document.addEventListener('motionchange', () => stopReaction())
  document.addEventListener('soundchange', () => {
    if (!soundEnabled()) silence()
  })
  render()
}

function silence() {
  if (!current) return
  current.abort.abort()
  current.source?.stop()
  current.source?.disconnect()
  current.source = null
  voiceActive(false)
}
export function stopReaction(owner) {
  if (!current || (owner && current.owner !== owner)) return
  silence()
  clearTimeout(current.timer)
  current.observer.disconnect()
  current.caption.textContent = current.original
  current.caption.removeAttribute('lang')
  current.el.removeAttribute('data-scene')
  current = undefined
}
async function speak(run) {
  const { signal } = run.abort
  const move = run.action.move
  const url = sounds['../../assets/voice/home/' + move + '-' + language + '.wav']
  voiceActive(true)
  // Unlock within the original click, including on mobile browsers.
  const [ctx, res] = await Promise.all([ensureReady(), fetch(url, { signal })])
  if (!res.ok || signal.aborted) throw Error('Unavailable recording')
  const bytes = await res.arrayBuffer()
  if (signal.aborted) return
  // The same 24 kHz mono WAVs and jaw envelope as on Android.
  run.cues = analyzeVoice(new Int16Array(bytes, 44), 24000)
  const buffer = await ctx.decodeAudioData(bytes)
  if (signal.aborted || current !== run || ctx.state !== 'running') return
  const elapsed = performance.now() - run.start
  if (elapsed + buffer.duration * 1000 > showDuration) return
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  run.source = source
  run.at = ctx.currentTime + Math.max(0, reactionDelay(move, buffer.duration * 1000) - elapsed) / 1000
  source.start(run.at)
}
export function startReaction(owner, i, el, caption, event) {
  stopReaction()
  const rect = el.getBoundingClientRect()
  const action = event?.detail
    ? next(i, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
    : next(i)
  const run = {
    owner,
    i,
    el,
    action,
    caption,
    original: caption.textContent,
    abort: new AbortController(),
    start: performance.now(),
  }
  current = run
  caption.lang = language
  caption.textContent = reactionLine(i, action, language === 'hi' ? 2 : 1)
  el.dataset.scene = action.move
  run.timer = setTimeout(() => {
    if (current === run) stopReaction()
  }, showDuration)
  run.observer = new IntersectionObserver(([entry]) => {
    if (current === run && !entry.isIntersecting) stopReaction()
  })
  run.observer.observe(el)
  if (soundEnabled())
    speak(run).catch(() => {
      if (current === run) silence()
    })
}

export function sceneFrame(i, now) {
  if (current?.i !== i) return
  const pose = reactionPose(i, current.action, Math.max(1, now - current.start))
  if (!pose) return
  const { source, at, cues } = current
  const t = source ? (source.context.currentTime - at) * 1000 : -1
  const voice =
    t >= 0 && t < source.buffer.duration * 1000 ? { ...atTime(cues, t), reaction: true } : undefined
  return { pose, voice }
}
