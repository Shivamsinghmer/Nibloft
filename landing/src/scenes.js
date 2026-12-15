import { cue } from './sounds'
import hearts from '../../assets/lottie/inky-tap.json?url'
import pages from '../../assets/lottie/folio-tap.json?url'
import quiz from '../../assets/lottie/zippy-hint.json?url'
import sprint from '../../assets/lottie/zippy-focus.json?url'
import graduate from '../../assets/lottie/folio-win.json?url'
import { icon } from './icons'
import { illustrate } from './scene-art'
import rider from '../assets/zippy-ride.json?url'
import author from '../../assets/lottie/folio-focus.json?url'
import detective from '../../assets/lottie/folio-hint.json?url'
import music from '../../assets/lottie/inky-focus.json?url'
import idea from '../../assets/lottie/inky-hint.json?url'
import approved from '../../assets/lottie/inky-win.json?url'
import trophy from '../../assets/lottie/zippy-win.json?url'

const sources = {
  hearts,
  pages,
  quiz,
  sprint,
  graduate,
  delivery: rider,
  story: author,
  mystery: detective,
  music,
  idea,
  approved,
  trophy,
}
const still = () => document.documentElement.classList.contains('paused')
const scenePlayers = new Set()
const downloads = new Map()
const $ = (selector) => document.querySelector(selector)

function download(name) {
  if (!downloads.has(name)) {
    downloads.set(
      name,
      fetch(sources[name])
        .then((response) => {
          if (!response.ok) throw Error('Animation unavailable')
          return response.json()
        })
        .then((data) => illustrate(name, data))
        .catch((error) => {
          downloads.delete(name)
          throw error
        }),
    )
  }
  return downloads.get(name)
}

// Each slot owns a single canvas. Late requests cannot replace a newer reaction.
// Painting pauses as soon as its section is out of view.
function slot(host) {
  const surface = document.createElement('span')
  surface.className = 'cartoon'
  surface.setAttribute('aria-hidden', 'true')
  host.append(surface)
  let instance,
    key,
    version = 0,
    visible = false,
    mode = 'loop',
    end,
    onStart
  function sync() {
    if (!instance) return
    if (still() || document.hidden || !visible) instance.pause()
    else if (mode !== 'hold') instance.play()
  }
  function clear() {
    version++
    key = null
    instance?.destroy()
    instance = null
    surface.replaceChildren()
    host.classList.remove('drawing')
  }
  async function play(name, options = {}) {
    const ticket = ++version
    let player, data
    try {
      ;[player, data] = await Promise.all([
        import('lottie-web/build/player/lottie_light_canvas.js'),
        download(name),
      ])
      if (version !== ticket) return
      instance?.destroy()
      surface.replaceChildren()
      mode = options.once ? 'once' : 'loop'
      end = options.end
      key = name
      instance = player.default.loadAnimation({
        container: surface,
        renderer: 'canvas',
        loop: mode === 'loop',
        autoplay: false,
        animationData: structuredClone(data),
        rendererSettings: { dpr: Math.min(devicePixelRatio, 2), preserveAspectRatio: 'xMidYMid meet' },
      })
      instance.setSubframe(false)
      instance.addEventListener('complete', () => {
        if (ticket !== version) return
        mode = 'hold'
        end?.()
      })
      instance.goToAndStop(still() ? 42 : 0, true)
      host.classList.add('drawing')
      options.start?.()
      sync()
    } catch {
      if (ticket === version) {
        clear()
        options.end?.()
      }
    }
  }
  const observe = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) onStart?.()
    sync()
  })
  observe.observe(host)
  const resize = new ResizeObserver(() => instance?.resize())
  resize.observe(surface)
  const api = {
    play,
    clear,
    sync,
    get name() {
      return key
    },
    onView(cb) {
      onStart = cb
    },
  }
  scenePlayers.add(api)
  return api
}

function syncAll() {
  for (const p of scenePlayers) p.sync()
}
document.addEventListener('visibilitychange', syncAll)
document.addEventListener('motionchange', syncAll)

// Let visitors replay a short act, or interrupt it with drag or speech.
export function installActs(buddies, stopVoice) {
  const acts = ['delivery', 'story', 'music']
  const labels = ['Ride along', 'Write a story', 'Dance break']
  const actors = buddies.map((o) => slot(o.el))
  const controls = [...document.querySelectorAll('.act')]
  let current = -1,
    timer
  function reset(i) {
    actors[i].clear()
    controls[i].innerHTML = icon('Play') + labels[i]
    controls[i].setAttribute('aria-pressed', 'false')
  }
  let cheering = false
  function cancel() {
    if (cheering) {
      actors.forEach((a) => a.clear())
      cheering = false
    }
    clearTimeout(timer)
    if (current !== -1) reset(current)
    current = -1
  }
  function perform(i) {
    cancel()
    current = i
    controls[i].innerHTML = icon('Cancel01') + 'Back to 3D'
    controls[i].setAttribute('aria-pressed', 'true')
    actors[i].play(acts[i], { once: true, end: cancel })
  }
  controls.forEach((button, i) => {
    reset(i)
    button.onclick = () => {
      stopVoice()
      if (current === i) cancel()
      else {
        cue(['Zippy', 'Folio', 'Inky'][i])
        perform(i)
      }
    }
    buddies[i].el.addEventListener('pointerdown', cancel)
    buddies[i].el.addEventListener('keydown', cancel)
  })
  document.addEventListener('motionchange', cancel)
  return {
    cancel,
    celebrate() {
      cancel()
      if (still()) return
      cheering = true
      const wins = ['trophy', 'graduate', 'approved']
      actors.forEach((actor, i) => actor.play(wins[i], { once: true, end: actor.clear }))
    },
    enter(i) {
      cancel()
      if (i < 0 || still()) return
      timer = setTimeout(() => {
        if (
          !still() &&
          controls[i].getBoundingClientRect().top > 0 &&
          controls[i].getBoundingClientRect().bottom < innerHeight
        )
          perform(i)
      }, 1450)
    },
  }
}

export function startCartoons() {
  const reader = slot($('.reader-art'))
  const actor = slot($('.preview-actor'))
  let expected = 'hearts'
  actor.onView(() => {
    if (actor.name !== expected) actor.play(expected)
  })
  $('.rehearsal').addEventListener('planchange', (e) => {
    expected = e.detail
    actor.play(expected)
  })
  reader.onView(() => {
    if (!reader.name) reader.play('mystery')
  })
  $('.faq-list').addEventListener('click', (e) => {
    if (e.target.closest('button[aria-expanded="true"]')) {
      reader.play('story', { once: true, end: () => reader.play('mystery') })
    }
  })

  const track = $('.post-road'),
    bike = $('.post-rider'),
    messenger = slot(bike)
  let trip,
    started = false
  function ride() {
    trip?.cancel()
    messenger.play('delivery', {
      once: true,
      start: () => {
        if (still()) return
        const distance = track.clientWidth - bike.offsetWidth
        trip = bike.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(' + distance + 'px)' }],
          {
            duration: 3960,
            easing: 'cubic-bezier(.42,0,.26,1)',
            fill: 'forwards',
          },
        )
      },
    })
  }
  const arrive = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) {
        trip?.pause()
        return
      }
      if (!started) {
        started = true
        ride()
      } else if (trip?.playState === 'paused' && !still()) trip.play()
    },
    { threshold: 0.25 },
  )
  arrive.observe(track)
  bike.onclick = () => {
    cue('Zippy')
    ride()
  }
  document.addEventListener('motionchange', () => {
    if (still()) trip?.pause()
    else if (trip?.playState === 'paused') trip.play()
  })
  window.addEventListener('resize', () => {
    if (trip) {
      trip.cancel()
      trip = null
    }
  })
}
