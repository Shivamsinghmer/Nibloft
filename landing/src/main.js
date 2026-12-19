import { referral } from './referral'
import { setupFilms } from './films'
import { setupReactions } from './reactions'
import './reactions.css'
import { setupPlans } from './plans'
import { startDuo } from './duo'
import { crew } from './content'
import { mountSections } from './sections.jsx'
import { setupSounds, cue, quiet, primeSound } from './sounds'
import { startCartoons } from './scenes'
import { startSceneMotion, playIntroduction } from './motion'
import { startScroll } from './scroll'
import { icon } from './icons'
import { animateCrew } from './crew'
import './success.css'
import './scenes.css'
const $ = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]

mountSections()
setupPlans()
all('[data-i]').forEach((span) => (span.outerHTML = icon(span.dataset.i)))

$('.descriptions').replaceChildren()
crew.forEach(([name, role, copy, art], i) => {
  $('.buddies').insertAdjacentHTML(
    'beforeend',
    `<button class="buddy" aria-label="Play with ${name}. Tap for five voiced reactions or drag to rotate." data-who="${i}"><span class="buddy-art"><span class="shade"></span><img alt="" src="/${name}.webp"><canvas aria-hidden="true"></canvas></span><span class="bubble" role="status">${name}</span></button>`,
  )
  $('.descriptions').insertAdjacentHTML(
    'beforeend',
    `<article hidden><div class="kicker">${icon(art)}${role}</div><h2>${name}</h2><p>${copy}</p><div class="story-actions"><button class="hear" data-voice="${i}">${icon('Voice')} Hear ${name}</button><button class="act"></button></div></article>`,
  )
  $('.dots').insertAdjacentHTML(
    'beforeend',
    `<button aria-label="Meet ${name}" data-slide="${i}"><img src="/${name}.webp" alt=""></button>`,
  )
})

all('.question button').forEach(
  (b) =>
    (b.onclick = () => {
      const open = b.getAttribute('aria-expanded') !== 'true'
      cue(open ? 'expand' : 'collapse')
      for (const btn of all('.question button')) {
        btn.closest('.question').dataset.open = String(btn === b && open)
        btn.setAttribute('aria-expanded', String(btn === b && open))
        btn.parentNode.nextElementSibling.setAttribute('aria-hidden', String(!(btn === b && open)))
      }
    }),
)

setupSounds()
setupReactions()
const api = animateCrew(crew)
startSceneMotion()
startCartoons()
const stopDuo = startDuo(api.stop)
setupFilms(() => {
  api.stop()
  stopDuo()
  quiet()
})
all('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()))
all('dialog').forEach((d) =>
  d.addEventListener('click', (e) => {
    if (
      e.target === d &&
      (e.clientX < d.getBoundingClientRect().left ||
        e.clientX > d.getBoundingClientRect().right ||
        e.clientY < d.getBoundingClientRect().top ||
        e.clientY > d.getBoundingClientRect().bottom)
    )
      d.close()
  }),
)
all('[data-privacy]').forEach((b) => (b.onclick = () => $('#privacy').showModal()))

all('.signup').forEach((el, index) => {
  el.innerHTML = `<form novalidate aria-label="Join the waitlist">
 <label>${icon('Mail01')}<input required aria-label="Email address" type="email" name="email" maxlength="254" autocomplete="email" placeholder="Your email address" aria-describedby="status-${index}"></label>
 <input type="text" tabindex="-1" name="company" hidden autocomplete="off">
 <button type="submit"><span>Join waitlist</span>${icon('ArrowRight02')}</button></form>
 <div class="success" hidden role="status"><span class="t-success-check" data-state="out">${icon('Tick02')}</span><span>You’re on the waitlist!<small>Check your inbox and spam folder.</small></span></div>
 <div class="error" id="status-${index}" role="alert"></div>`
  const form = el.querySelector('form'),
    error = el.querySelector('.error'),
    button = form.querySelector('button'),
    input = form.elements.email
  input.oninput = () => {
    error.textContent = ''
    input.removeAttribute('aria-invalid')
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (form.dataset.pending) return
    const invalid = () => {
      error.textContent = 'Enter a valid email address.'
      input.setAttribute('aria-invalid', 'true')
      input.focus()
    }
    if (!input.validity.valid || !input.value.split('@')[1]?.includes('.')) return invalid()
    primeSound()
    form.dataset.pending = 'yes'
    error.textContent = ''
    button.disabled = true
    input.readOnly = true
    button.firstChild.textContent = 'Joining…'
    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          form: index === 0 ? 'hero' : 'loft',
          source: referral(location.search, document.referrer),
        }),
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 400) {
        invalid()
        return
      }
      if (!response.ok || !(await response.json()).ok) throw Error()
      window.dispatchEvent(new Event('nibloft:waitlist-accepted'))
      all('.signup').forEach((group) => {
        group.querySelector('form').hidden = true
        group.querySelector('form').reset()
        group.querySelector('.error').textContent = ''
        group.querySelector('.success').hidden = false
        const check = group.querySelector('.t-success-check')
        const path = check.querySelector('path')
        if (path) {
          const len = Math.ceil(path.getTotalLength()) + 1
          path.style.strokeDasharray = len
          path.style.strokeDashoffset = len
        }
        void check.offsetWidth
        check.dataset.state = 'in'
      })
      cue('joined')
      api.celebrate()
    } catch {
      error.textContent = 'Couldn’t join right now. Please try again shortly.'
    } finally {
      delete form.dataset.pending
      button.disabled = false
      input.readOnly = false
      button.firstChild.textContent = 'Join waitlist'
    }
  }
})

startScroll()
playIntroduction()
