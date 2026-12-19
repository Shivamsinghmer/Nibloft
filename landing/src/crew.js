import { loadProps, startReaction, stopReaction, sceneFrame } from './reactions'
import { cue, voiceActive } from './sounds'
import { installActs } from './scenes'
import { glideTo } from './scroll'
import { scroll } from 'motion'
import { burst } from './motion'
import { createStage, unpackModel } from '../../src/three/stage.ts'
import { atTime } from '../../src/services/articulation.ts'
import zippy from '../../assets/models/Zippy.glb?url'
import folio from '../../assets/models/Folio.glb?url'
import inky from '../../assets/models/Inky.glb?url'
import samples from './duo-voice.json'
const voices = ['zippy', 'folio', 'inky']
import { icon } from './icons'
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const lerp = (a, b, s) => a + (b - a) * s
const mod = (n, len) => ((n % len) + len) % len
const grounds = ['#ffefc7', '#c1fae7', 'var(--inky-sky)']
const accents = ['#a25311', '#087463', '#6941cd']

export function animateCrew(names) {
  const $ = (s) => document.querySelector(s)
  const all = (s) => Array.from(document.querySelectorAll(s))
  const stage = $('.stage'),
    journey = $('.journey'),
    story = $('.story'),
    intro = $('.opening')
  const sky = $('.sky'),
    aura = $('.aura')
  const visitors = $('.visitors'),
    group = $('.buddies'),
    join = $('#join')
  let visiting = false,
    arrival = 0,
    progress = 0
  const pref = matchMedia('(prefers-reduced-motion: reduce)')
  const mobile = matchMedia('(max-width: 680px)')
  const widePhone = matchMedia('(max-height:530px) and (orientation:landscape)')
  let focusCrew = false
  let paused = pref.matches,
    active = -1,
    dirty = true,
    offscreen = false,
    mouseX = 0,
    mouseY = 0
  let audio = null,
    speaker = -1,
    cues = voices.map((id) => Uint8Array.from(atob(samples[id].cues), (v) => v.charCodeAt(0)))
  let w, h, range, fold
  const buttons = all('.hear')
  const list = all('.buddy').map((el, i) => ({
    el,
    i,
    yaw: 0,
    lastTap: -5,
    drag: null,
    turnedAt: 0,
    draw: null,
  }))
  async function loadModel(obj) {
    const canvas = obj.el.querySelector('canvas')
    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    })
    if (!gl) return
    // Expo's endFrameEXP presents the frame. Browsers present it automatically.
    gl.endFrameEXP = () => {}
    const [res, props] = await Promise.all([fetch([zippy, folio, inky][obj.i]), loadProps(names[obj.i][0])])
    if (!res.ok) return
    const data = new Uint8Array(await res.arrayBuffer())
    function initialize() {
      canvas.width = canvas.height = Math.min(
        900,
        Math.round(Math.max(440, Math.min(innerHeight, innerWidth) * devicePixelRatio)),
      )
      obj.draw = createStage(gl, unpackModel(data), obj.i, props)
      dirty = true
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      obj.draw = null
      obj.el.classList.remove('ready')
    })
    canvas.addEventListener('webglcontextrestored', initialize)
    initialize()
  }
  function stop() {
    stopReaction('crew')
    if (audio) {
      audio.pause()
      voiceActive(false)
      audio = null
    }
    if (speaker >= 0) buttons[speaker].innerHTML = icon('Voice') + ' Hear ' + names[speaker][0]
    speaker = -1
    dirty = true
  }
  const acts = installActs(list, stop)
  function speak(i) {
    acts.cancel()
    const again = i === speaker
    stop()
    if (again) return
    speaker = i
    const clip = new Audio('/' + voices[i] + '-hello.wav?v=5')
    audio = clip
    voiceActive(true)
    buttons[i].innerHTML = icon('Pause') + ' Stop'
    clip.onended = () => {
      if (clip === audio) stop()
    }
    clip.play().catch(() => {
      if (audio === clip) {
        stop()
        buttons[i].textContent = 'Try voice again'
      }
    })
  }
  function react(o) {
    o.lastTap = performance.now() / 1000
    o.yaw = 0
    if (o.el.offsetWidth) burst(o.el, names[o.i][3], o.i)
    o.el.classList.add('acting')
    clearTimeout(o.timeout)
    o.timeout = setTimeout(() => o.el.classList.remove('acting'), 1450)
    dirty = true
  }
  for (const o of list) {
    const b = o.el
    loadModel(o).catch(() => {})
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      o.drag = { start: e.clientX, angle: o.yaw }
      o.moved = false
      b.setPointerCapture(e.pointerId)
    })
    b.addEventListener('pointermove', (e) => {
      if (!o.drag) return
      const dx = e.clientX - o.drag.start
      if (Math.abs(dx) > 6) o.moved = true
      if (o.moved) {
        stopReaction('crew')
        o.yaw = o.drag.angle + dx * 0.016
        o.turnedAt = performance.now() + 850
        dirty = true
      }
    })
    b.onlostpointercapture = () => {
      o.drag = null
    }
    b.onclick = (e) => {
      if (!o.moved || e.detail === 0) {
        acts.cancel()
        stop()
        o.yaw = 0
        o.lastTap = -5
        startReaction('crew', o.i, b, b.querySelector('.bubble'), e)
        dirty = true
      }
    }
    b.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        stopReaction('crew')
        o.yaw += e.key === 'ArrowLeft' ? -0.48 : 0.48
        o.turnedAt = performance.now() + 1100
        dirty = true
      }
    }
    buttons[o.i].onclick = () => {
      react(o)
      speak(o.i)
    }
  }
  function motion() {
    document.documentElement.classList.toggle('paused', paused)
    document.dispatchEvent(new Event('motionchange'))
    $('.motion').innerHTML = icon(paused ? 'Play' : 'Pause')
    $('.motion').title = paused ? 'Play animation' : 'Pause animation'
    $('.motion').setAttribute('aria-label', $('.motion').title)
    dirty = true
  }
  motion()
  pref.onchange = () => {
    paused = pref.matches
    motion()
  }
  $('.motion').onclick = () => {
    paused = !paused
    motion()
  }
  function measure() {
    w = stage.clientWidth
    h = stage.clientHeight
    range = journey.clientHeight - h
    progress = clamp((scrollY - journey.offsetTop) / range) * 3
    fold = $('#signup').getBoundingClientRect().bottom - intro.getBoundingClientRect().top
    dirty = true
  }
  measure()
  new ResizeObserver(measure).observe(stage)
  document.fonts.ready.then(measure)
  window.addEventListener('resize', measure)
  function jump(i, instant = false) {
    if (!instant) cue(names[mod(i, 3)][0])
    const top = journey.offsetTop + (range * (0.81 + mod(i, 3) * 0.94)) / 3
    glideTo(top, paused || instant)
  }
  all('a[href="#crew"]').forEach(
    (link) =>
      (link.onclick = (e) => {
        e.preventDefault()
        focusCrew = e.detail === 0
        jump(0)
      }),
  )
  if (location.hash === '#crew') jump(0, true)
  all('[data-step]').forEach((b) => (b.onclick = () => jump(active + Number(b.dataset.step))))
  all('[data-slide]').forEach((b) => (b.onclick = () => jump(Number(b.dataset.slide))))
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || paused) return
      mouseX = (e.clientX / w) * 2 - 1
      mouseY = (e.clientY / h) * 2 - 1
    },
    { passive: true },
  )
  // Motion drives both scroll timelines. The shader clock stays independent
  // so blinking, voice articulation and touch rotation work at rest.
  scroll(
    (_, info) => {
      progress = clamp((info.y.current - journey.offsetTop) / range) * 3
      dirty = true
    },
    { trackContentSize: true },
  )
  scroll(
    (p) => {
      arrival = p
      dirty = true
    },
    { target: join, offset: ['start 89%', 'center 58%'], trackContentSize: true },
  )
  const articles = all('.descriptions article'),
    dots = all('[data-slide]')
  function show(i) {
    acts.enter(i)
    if (active !== i) stop()
    active = i
    const reading = i >= 0
    intro.inert = reading
    story.inert = !reading
    story.classList.toggle('shown', reading)
    stage.classList.toggle('reading', reading)
    list.forEach((o) => {
      o.el.inert = reading && o.i !== i
    })
    articles.forEach((article, k) => {
      article.hidden = i !== k
      dots[k].setAttribute('aria-current', String(k === i))
    })
    if (reading && focusCrew) {
      buttons[i].focus({ preventScroll: true })
      focusCrew = false
    }
    stage.style.setProperty('--accent', accents[Math.max(i, 0)])
  }
  show(-1)
  let prev = 0,
    clock = 0,
    last = -10
  function update(now) {
    requestAnimationFrame(update)
    if ((offscreen || paused) && !dirty && !audio) return
    if (now - prev < 30 && !dirty) return
    const dt = Math.min(0.05, (now - prev) / 1000)
    prev = now
    if (!paused) clock += dt
    const pos = progress
    const inLoft = scrollY + h >= join.offsetTop
    if (visiting !== inLoft) {
      acts.cancel()
      visiting = inLoft
      stop()
      const parent = visiting ? visitors : stage
      parent.insertBefore(group, visiting ? null : story)
      for (const o of list) o.el.inert = !visiting && active >= 0 && o.i !== active
    }
    offscreen = !visiting && scrollY > journey.offsetTop + range + h
    if (offscreen) {
      if (audio) stop()
      stopReaction('crew')
      dirty = false
      return
    }
    if (visiting) {
      const width = visitors.clientWidth
      const height = visitors.clientHeight
      for (const o of list) {
        const step = paused ? 1 : smooth(arrival * 1.24 - o.i * 0.12)
        const size = width * (o.i === 1 ? 0.366 : 0.343)
        const angle = (o.i - 1) * (1 - step) * 27
        const dx = (0.5 + (o.i - 1) * 0.307) * width - size / 2
        const dy = height - size * 0.93 + size * 0.78 * (1 - step)
        o.el.style.visibility = 'visible'
        o.el.style.width = size + 'px'
        o.el.style.transform = `translate3d(${dx}px,${dy}px,0) rotate(${angle}deg) scale(${0.44 + 0.56 * step})`
        draw(o, clock, now, dt, (1 - o.i) * (0.27 + (1 - step) * 2), 0, step)
      }
      dirty = false
      return
    }
    const chapter = pos < 0.46 ? -1 : Math.min(2, Math.floor((pos - 0.46) / 0.94))
    if (active !== chapter) show(chapter)
    const compact = widePhone.matches
    const phone = mobile.matches && !compact
    const enter = paused ? Number(active >= 0) : smooth(pos / 0.74)
    if (last !== pos || dirty) {
      const pop = paused ? enter : smooth(pos / 0.49)
      intro.style.opacity = String(1 - pop)
      intro.style.transform = paused ? 'none' : `translateY(${-pop * 21}%)`
      sky.style.opacity = String(1 - enter)
      sky.style.transform = `scale(${1 + enter * 0.3})`
      aura.style.opacity = String(enter)
      let hue = smooth((pos - 0.99) / 0.82) + smooth((pos - 1.93) / 0.82)
      if (paused) hue = Math.max(0, active)
      const a = Math.min(1, Math.floor(hue))
      aura.style.setProperty(
        '--ground',
        `color-mix(in srgb,${grounds[a]},${grounds[a + 1]} ${(hue - a) * 100}%)`,
      )

      const since = pos - 0.46 - Math.max(active, 0) * 0.94
      const alpha = paused
        ? Number(active >= 0)
        : smooth(since / 0.2) * (active === 2 ? 1 : 1 - smooth((since - 0.72) / 0.22))
      story.style.opacity = String(alpha)
      $('.descriptions').style.translate = `0 ${(1 - alpha) * 28}px`
      last = pos
    }
    const startY = Math.max(h * (phone ? 0.704 : 0.735), fold + Math.min(h * 0.168, w * 0.131))
    const spread = phone ? w * 0.311 : Math.min(w * 0.217, h * 0.379)
    const groupSize = phone ? Math.min(w * 0.456, h * 0.35) : Math.min(w * 0.302, h * 0.36)
    for (const o of list) {
      const { i, el } = o
      const center = 0.93 + i * 0.94
      const phase = pos - center
      const rise = smooth((phase + 0.53) / 0.44)
      const leave = i === 2 ? 0 : smooth((phase - 0.24) / 0.45)
      const heroX = compact ? w * (0.755 + (i - 1) * 0.149) : w * 0.5 + (i - 1) * spread
      const heroY = compact ? h * (i === 1 ? 0.615 : 0.494) : startY + (i === 1 ? h * 0.018 : 0)
      const size = (compact ? Math.min(w * 0.209, h * 0.51) : groupSize) * (i === 1 ? 1.05 : 0.94)
      const goal = phone ? Math.min(w * 0.79, h * 0.45) : Math.min(w * 0.54, h * 0.87)
      let factor = paused ? Number(active === i) : rise * (1 - leave)
      if (i === 0 && !paused) factor = enter * (1 - leave)
      const retire = paused ? enter : smooth(pos / 0.58)
      const heroWeight = i === 0 ? 1 - enter : 1 - retire
      const scale = heroWeight * size + goal * factor
      if (scale < 4) {
        el.style.visibility = 'hidden'
        continue
      }
      el.style.visibility = 'visible'
      const x =
        (heroX * heroWeight + factor * (w * (phone ? 0.5 : 0.28))) / (heroWeight + factor) +
        (paused ? 0 : (1 - heroWeight - factor) * w * (leave ? -0.25 : 0.27))
      const y =
        (heroY * heroWeight + factor * (h * (phone ? (h <= 690 ? 0.244 : 0.274) : 0.485))) /
          (heroWeight + factor) +
        (paused ? 0 : (1 - heroWeight - factor) * h * 0.16)
      const lean = (i === 0 ? -1 : i === 2 ? 1 : 0) * (paused ? 0 : 3.7 + 1.7 * Math.sin(clock * 1.9 + i))
      const angle = paused ? 0 : lean * heroWeight + (1 - factor - heroWeight) * -28
      el.style.width = scale + 'px'
      el.style.transform = `translate3d(${x - scale / 2}px,${y - scale / 2}px,0) rotate(${angle}deg)`
      const turn = paused
        ? 0
        : (i === 0 ? Math.PI * 2 * smooth(pos / 0.77) : Math.PI * (rise - 1) * 1.61 * retire) +
          leave * Math.PI * 1.23
      const yaw =
        turn + (1 - i) * 0.2 * heroWeight + (paused ? 0 : 0.18 * mouseX + factor * 0.36 * Math.sin(phase * 4))
      const pitch = paused ? 0 : 0.105 * mouseY + 0.2 * (1 - heroWeight - factor)
      draw(o, clock, now, dt, yaw, pitch, clamp((phase + 0.31) / 0.49))
    }
    dirty = false
  }
  function draw(o, clock, now, dt, yaw, pitch, entrance) {
    const { i, el } = o
    const age = now / 1000 - o.lastTap
    if (!o.drag && now > o.turnedAt && !paused) {
      o.yaw = Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw)) * Math.exp(-dt * 6)
    }
    const tap = paused ? 1 : clamp(age / 1.25)
    const beat = paused ? 1 : Math.min(clamp(age / 1.13), entrance)
    const mouth =
      audio && speaker === i && !audio.paused && cues[i]
        ? atTime(cues[i], audio.currentTime * 1000)
        : undefined
    if (o.draw && !el.classList.contains('drawing')) {
      const scene = !paused && sceneFrame(i, now)
      if (scene) {
        const { pose, voice } = scene
        o.draw(clock + i * 0.55, pose.yaw, pose.pitch, 1, 4, voice, 1, pose)
      } else
        o.draw(
          clock + i * 0.55,
          yaw + o.yaw,
          pitch,
          beat,
          !paused && age < 1.4 ? 4 : speaker === i ? 1 : 0,
          mouth,
          tap,
        )
      el.classList.add('ready')
    }
  }
  requestAnimationFrame(update)
  return {
    stop,
    celebrate: () => {
      list.forEach(react)
      acts.celebrate()
    },
  }
}
