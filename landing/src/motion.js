import { setupPreview } from './preview'
import { animate as enter } from 'motion/mini'
import { animate, scroll, stagger } from 'motion'
import { icon } from './icons'

const still = () => document.documentElement.classList.contains('paused')
const $ = (selector) => document.querySelector(selector)

// The renderer owns the sky and each buddy's position. Animate their wrappers
// so the end of the entrance is also the first frame of the scroll scene.
export async function playIntroduction() {
  const stage = $('.stage')
  const events = new AbortController()
  const effects = []
  const restore = []
  let timeout
  function finish() {
    if (events.signal.aborted) return
    clearTimeout(timeout)
    events.abort()
    stage.removeAttribute('data-arrival')
    for (const effect of effects) effect.cancel()
    for (const reset of restore) reset()
  }
  const skip = () =>
    still() || location.hash || scrollY > 0 || getComputedStyle($('.opening')).opacity !== '0'
  if (skip()) return finish()

  for (const type of ['wheel', 'pointerdown', 'keydown', 'scroll', 'pagehide', 'hashchange', 'focusin']) {
    window.addEventListener(type, finish, { passive: true, signal: events.signal })
  }
  document.addEventListener('motionchange', finish, { signal: events.signal })

  // Reuse the preloaded CSS image. Slow or failed requests must never lock out signup.
  const meadow = new Image()
  meadow.src = '/meadow.webp'
  timeout = setTimeout(finish, 1600)
  try {
    await meadow.decode()
    if (events.signal.aborted) return
    if (skip()) return finish()
    clearTimeout(timeout)
    function play(selector, frames, options) {
      const elements = stage.querySelectorAll(selector)
      // Motion commits its final frame inline. Remove only entrance properties
      // so blur and scale don't leave extra compositing layers while scrolling.
      for (const { style } of elements) {
        for (const key of Object.keys(frames)) {
          const initial = style[key]
          restore.push(() => (style[key] = initial))
        }
      }
      const effect = enter(elements, frames, options)
      effects.push(effect)
      return effect
    }

    stage.dataset.arrival = 'meadow'
    // Keep the soft edges of the zoomed image outside even narrow viewports.
    const blur = Math.min(12, Math.min(stage.clientWidth, stage.clientHeight) * 0.018)
    const landscape = {
      opacity: [0, 1, 1],
      filter: [`blur(${blur}px)`, 'blur(0px)'],
      scale: [1.12, 1],
    }
    // The white hold and meadow take 0.65s. The stagger then runs for 1.35s.
    await play('.backdrop', landscape, { delay: 0.1, duration: 0.55, ease: [0.38, 0.03, 0.21, 1] })
    if (events.signal.aborted) return
    stage.dataset.arrival = 'playing'
    const rise = {
      opacity: [0, 1],
      filter: ['blur(9px)', 'blur(0px)'],
      scale: ['0.91 0.76', '1 1'],
      translate: ['0 18px', '0 0px'],
    }
    const pop = {
      opacity: [0, 1, 1, 1],
      filter: ['blur(8px)', 'blur(1px)', 'blur(0px)', 'blur(0px)'],
      scale: ['0.44 0.32', '0.95 1.09', '1.04 0.96', '1 1'],
      translate: ['0 22px', '0 -10px', '0 0px', '0 0px'],
    }
    const glint = { opacity: [0, 1, 1], scale: [0, 1.18, 1] }
    const steps = [
      ['header .brand', 0.05],
      ['header nav a', 0.1, rise, 0.24, 0.04],
      ['header .watch', 0.23],
      ['.headline-line', 0.28, rise, 0.3, 0.08],
      ['h1 .highlight', 0.45, glint],
      ['h1 .spark', 0.5, glint, 0.23, 0.05],
      ['.intro > p', 0.58],
      ['#signup', 0.66],
      ['.buddy-art', 0.75, pop, 0.34, 0.09],
      ['.explore', 1.03],
      ['.effects, .motion', 1.07, rise, 0.23, 0.05],
    ]
    for (const [selector, start, frames = rise, duration = 0.26, gap = 0] of steps) {
      play(selector, frames, {
        duration,
        delay: stagger(gap, { startDelay: start }),
        ease: [0.22, 0.72, 0.25, 1],
      })
    }
    await Promise.all(effects)
  } catch {
    // Leave the site usable if image decoding or browser animation fails.
  } finally {
    finish()
  }
}

export function startSceneMotion() {
  const section = $('.ss-stage')
  const floating = $('.floating')
  const scenes = [
    [
      section,
      (n) => {
        section.style.setProperty('--zoom', String(1.09 - n * 0.09))
      },
    ],
    [
      $('#join'),
      (n) => {
        floating.style.scale = String(1.065 - 0.065 * n)
        floating.style.translate = '0 ' + (1 - n) * 10 + 'px'
      },
    ],
  ]
  for (const [target, draw] of scenes) {
    let value = 0
    const apply = () => draw(still() ? 1 : value)
    scroll(
      (p) => {
        value = p
        apply()
      },
      { target, offset: ['start end', 'center 60%'], trackContentSize: true },
    )
    document.addEventListener('motionchange', apply)
  }
  setupPreview()
}

// Each companion scatters its own small constellation when tapped.
export function burst(button, symbol, index) {
  if (still()) return
  button.querySelectorAll('.fleck').forEach((el) => el.remove())
  const radius = Math.min(button.clientWidth * 0.5, innerWidth * 0.4)
  for (let k = 0; k < 6; k++) {
    const spark = document.createElement('span')
    spark.className = 'fleck'
    spark.style.color = ['#ffe454', '#89ffe1', '#ebccff'][index]
    spark.innerHTML = icon(k % 2 ? 'Stars' : symbol)
    button.append(spark)
    const angle = Math.PI * (1.07 + k * 0.17)
    const x = radius * Math.cos(angle),
      y = radius * Math.sin(angle)
    const effect = animate(
      spark,
      {
        x: [x * 0.42, x * 0.93, x * 1.14],
        y: [y * 0.5, y * 1.02, y * 1.15 - 14],
        rotate: [-15, 18, 32],
        scale: [0.25, 1.15, 0.65],
        opacity: [0, 1, 0],
      },
      { duration: 0.88, delay: k * 0.033, ease: 'easeOut' },
    )
    effect.then(() => spark.remove())
  }
}
