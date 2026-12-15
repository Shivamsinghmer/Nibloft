import { setupPreview } from './preview'
import { animate as enter } from 'motion/mini'
import { animate, scroll, stagger } from 'motion'
import { icon } from './icons'

const still = () => document.documentElement.classList.contains('paused')
const $ = (selector) => document.querySelector(selector)

// Only run this sequence on an ordinary arrival at the meadow. Animating
// individual CSS properties leaves the 3D renderer's transforms intact.
export function playIntroduction() {
  if (still() || location.hash || scrollY > 0) return
  const events = new AbortController()
  const effects = []
  function finish() {
    events.abort()
    for (const effect of effects) effect.cancel()
  }
  const rise = { opacity: [0.65, 1], translate: ['0 12px', '0 0'] }
  const pop = { opacity: [0, 1, 1], scale: [0.65, 1.045, 1], translate: ['0 34px', '0 -6px', '0 0'] }
  const glint = { opacity: [0, 1, 1], scale: [0, 1.18, 1] }
  const steps = [
    ['header .brand', 0],
    ['header nav a', 0.06],
    ['header .watch', 0.2],
    ['.headline-line', 0.28, rise, 0.53, 0.16],
    ['h1 .highlight', 0.57, glint, 0.43],
    ['h1 .spark', 0.63, glint, 0.43, 0.06],
    ['.intro > p', 0.77],
    ['#signup', 0.91],
    ['.buddy', 1.07, pop, 0.54, 0.15],
    ['.explore', 1.6],
    ['.motion, .effects', 1.69],
  ]
  for (const [selector, start, frames = rise, duration = 0.44, gap = 0.045] of steps) {
    const elements = document.querySelectorAll(selector)
    effects.push(
      enter(elements, frames, {
        duration,
        delay: stagger(gap, { startDelay: start * 0.54 }),
        ease: [0.2, 0.76, 0.24, 1],
      }),
    )
  }
  Promise.all(effects).then(finish)
  // Scrolling, keyboard navigation or a tap takes priority over the intro.
  for (const type of ['wheel', 'pointerdown', 'keydown', 'scroll', 'pagehide']) {
    window.addEventListener(type, finish, { passive: true, signal: events.signal })
  }
  document.addEventListener('motionchange', finish, { signal: events.signal })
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
