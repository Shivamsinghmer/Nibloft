import { createStage, unpackModel } from '../../../src/three/stage.ts'
import { duration, pose, effects } from './moves'
import Zippy from '../../../assets/models/Zippy.glb?url'
import ZippyPoster from './portraits/Zippy.webp'
import Folio from '../../../assets/models/Folio.glb?url'
import FolioPoster from './portraits/Folio.webp'
import Inky from '../../../assets/models/Inky.glb?url'
import InkyPoster from './portraits/Inky.webp'
import Lumi from '../../../assets/models/Lumi.glb?url'
import LumiPoster from './portraits/Lumi.webp'
import Dash from '../../../assets/models/Dash.glb?url'
import DashPoster from './portraits/Dash.webp'
const names = ['Zippy', 'Folio', 'Inky', 'Lumi', 'Dash']
const models = [Zippy, Folio, Inky, Lumi, Dash]
const posters = [ZippyPoster, FolioPoster, InkyPoster, LumiPoster, DashPoster]
const cap = (x, r) => Math.min(r, Math.max(-r, x))
export class NibloftMascot extends HTMLElement {
  static observedAttributes = ['character', 'paused']
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>
:host{display:block;width:100%;aspect-ratio:1;position:relative;user-select:none;-webkit-user-select:none}
button,canvas,img{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:none;object-fit:contain}
button{border-radius:40%;cursor:grab;touch-action:pan-y pinch-zoom;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid var(--focus,#ffd46e);outline-offset:-6px}
button:active{cursor:grabbing}
img,canvas{pointer-events:none}
:host([data-ready]) img{visibility:hidden}
:host(:not([data-ready])) canvas:first-of-type{visibility:hidden}
</style><button type="button"><img alt="" draggable="false"><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas></button>`
    this.button = this.shadowRoot.querySelector('button')
    this.poster = this.shadowRoot.querySelector('img')
    ;[this.canvas, this.fx] = this.shadowRoot.querySelectorAll('canvas')
    this.ctx = this.fx.getContext('2d')
    this.pref = matchMedia('(prefers-reduced-motion: reduce)')
    this.tick = this.tick.bind(this)
    this.clock = 0
    this.last = 0
    this.frame = 0
    this.yaw = 0
    this.pitch = 0
    this.target = [0, 0]
    this.gaze = [0, 0]
    this.action = 'idle'
    this.started = 0
    this.rest = 0
  }
  get character() {
    return names[this.index]
  }
  get paused() {
    return this.hasAttribute('paused') || this.pref.matches
  }
  connectedCallback() {
    this.abort = new AbortController()
    const on = (el, event, fn) => el.addEventListener(event, fn, { signal: this.abort.signal })
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting
      if (this.visible) this.load()
      this.redraw()
    })
    this.observer.observe(this)
    this.sizeObserver = new ResizeObserver(() => this.redraw())
    this.sizeObserver.observe(this)
    on(document, 'visibilitychange', () => this.redraw())
    on(this.pref, 'change', () => this.redraw())
    on(this.canvas, 'webglcontextlost', (e) => {
      e.preventDefault()
      this.release()
      this.redraw()
    })
    on(this.canvas, 'webglcontextrestored', () => this.load())
    const b = this.button
    on(b, 'pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return
      this.moved = false
      this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, id: e.pointerId }
      b.setPointerCapture(e.pointerId)
    })
    on(b, 'pointermove', (e) => {
      const rect = b.getBoundingClientRect()
      if (this.drag?.id === e.pointerId) {
        const d = this.drag,
          dx = e.clientX - d.x,
          dy = e.clientY - d.y
        if (!this.moved && Math.hypot(dx, dy) < 6) return
        this.onRotate?.()
        this.moved = true
        this.yaw = d.yaw + (dx * 2 * Math.PI) / rect.width
        this.pitch = cap(d.pitch + (dy * 1.65) / rect.height, 0.55)
        this.rest = performance.now() + 1400
      } else if (e.pointerType === 'mouse')
        this.target = [
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          ((e.clientY - rect.top) / rect.height) * 2 - 1,
        ]
      this.redraw()
    })
    on(b, 'lostpointercapture', () => {
      this.drag = null
      this.redraw()
    })
    on(b, 'pointerleave', () => {
      this.target = [0, 0]
    })
    on(b, 'click', (e) => {
      if (!this.moved || !e.detail) this.play('special')
    })
    on(b, 'keydown', (e) => {
      if (['Home', 'ArrowLeft', 'ArrowRight'].includes(e.key)) this.onRotate?.()
      if (e.key === 'Home') this.reset()
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      this.yaw += e.key === 'ArrowLeft' ? -0.55 : 0.55
      this.rest = performance.now() + 1800
      this.redraw()
    })
    this.select()
  }
  disconnectedCallback() {
    this.abort.abort()
    this.observer.disconnect()
    this.sizeObserver.disconnect()
    this.visible = false
    this.drag = null
    this.redraw()
    this.release()
  }
  attributeChangedCallback(attr) {
    if (!this.abort || !this.isConnected) return
    if (attr === 'character') this.select()
    else this.redraw()
  }
  select() {
    const name = this.getAttribute('character')?.toLowerCase()
    const i = names.findIndex((n) => n.toLowerCase() === name)
    this.index = i < 0 ? 3 : i
    this.poster.src = posters[this.index]
    this.button.setAttribute(
      'aria-label',
      'Play with ' + this.character + '. Drag or use arrow keys to rotate.',
    )
    this.release()
    this.reset()
    if (this.visible) this.load()
  }
  release() {
    this.pending?.abort()
    this.pending = null
    this.draw?.dispose()
    this.draw = null
    this.removeAttribute('data-ready')
  }
  async load() {
    if (!this.isConnected || this.draw || this.pending) return
    const job = (this.pending = new AbortController())
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: false,
        powerPreference: 'low-power',
      })
      if (!gl || gl.isContextLost()) return
      const [res, props] = await Promise.all([
        fetch(models[this.index], { signal: job.signal }),
        this.loadProps?.(this.character, job.signal),
      ])
      if (!res.ok) throw Error('Model unavailable')
      const mesh = unpackModel(new Uint8Array(await res.arrayBuffer()))
      if (this.pending !== job || job.signal.aborted) return
      this.draw = createStage(gl, mesh, this.index, props)
      this.redraw()
    } catch {
      if (!job.signal.aborted) this.dispatchEvent(new CustomEvent('mascotfallback'))
    } finally {
      if (this.pending === job) this.pending = null
    }
  }
  reset() {
    this.yaw = this.pitch = this.rest = 0
    this.poster.style.transform = ''
    this.target = [0, 0]
    this.gaze = [0, 0]
    this.action = 'idle'
    this.redraw()
  }
  play(action = 'special') {
    if (!Object.hasOwn(duration, action)) throw new RangeError('Unknown mascot action')
    this.action = action
    this.started = this.clock
    this.yaw = this.pitch = this.rest = 0
    if (!this.draw && !this.paused)
      this.poster.animate(
        [{ transform: 'none' }, { transform: 'translateY(-5%) rotate(-8deg)' }, { transform: 'none' }],
        { duration: 620, easing: 'ease-out' },
      )
    this.dispatchEvent(
      new CustomEvent('mascotaction', { bubbles: true, detail: { character: this.character, action } }),
    )
    this.redraw()
  }
  redraw() {
    cancelAnimationFrame(this.frame)
    this.last = 0
    if (this.visible && !document.hidden && this.isConnected) this.frame = requestAnimationFrame(this.tick)
  }
  tick(now) {
    const still = this.paused,
      delta = this.last ? (now - this.last) / 1000 : 1 / 60
    if (!still) this.frame = requestAnimationFrame(this.tick)
    if (delta < 0.016 && !still) return
    this.last = now
    const dt = still ? 0 : Math.min(0.085, delta)
    this.clock += dt
    if (!this.drag && now > this.rest && !still) {
      this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)) * Math.exp(-dt * 6)
      this.pitch *= Math.exp(-dt * 6)
    }
    const size = Math.min(900, Math.max(2, Math.round(this.clientWidth * Math.min(2, devicePixelRatio))))
    if (this.canvas.width !== size || this.canvas.height !== size) {
      this.canvas.width = this.canvas.height = this.fx.width = this.fx.height = size
    }
    this.gaze = this.gaze.map((v, i) => (still ? 0 : v + (this.target[i] - v) * (1 - Math.exp(-dt * 7))))
    const age = this.clock - this.started
    if (this.action !== 'idle' && age >= duration[this.action]) this.action = 'idle'
    const action = still ? 'idle' : this.action
    const scene = !still && this.sceneFrame?.(this.index, now)
    if (scene && this.draw) {
      const { pose: body, voice } = scene
      this.draw(this.clock + this.index * 0.74, body.yaw, body.pitch, 1, 4, voice, 1, body)
      this.ctx?.clearRect(0, 0, size, size)
      if (!this.hasAttribute('data-ready')) this.setAttribute('data-ready', '')
      return
    }
    const body = pose(this.index, action, age, ...this.gaze)
    if (this.draw) {
      this.draw(
        still ? 0.1 : this.clock + this.index * 0.74,
        this.yaw + body.yaw,
        this.pitch + body.pitch,
        body.beat,
        body.motion,
        (!still && this.voiceFrame?.()) || body.mouth,
        body.touch,
        body,
      )
      if (!this.hasAttribute('data-ready')) this.setAttribute('data-ready', '')
    } else this.poster.style.transform = 'perspective(600px) rotateY(' + this.yaw + 'rad)'
    if (this.ctx) effects(this.ctx, this.index, action, age)
  }
}
if (!customElements.get('nibloft-mascot')) customElements.define('nibloft-mascot', NibloftMascot)
