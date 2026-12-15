import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

let lenis

// Motion observes actual page scroll. A single Lenis instance moves the page
// for both wheel input and chapter jumps, leaving swipes native on phones.
export function startScroll() {
  function sync() {
    if (document.documentElement.classList.contains('paused')) {
      lenis?.destroy()
      lenis = undefined
      return
    }
    lenis ??= new Lenis({ autoRaf: true, lerp: 0.105, smoothWheel: true, syncTouch: false })
    if (document.querySelector('dialog[open]')) lenis.stop()
    else lenis.start()
  }
  sync()
  document.addEventListener('motionchange', sync)
  const dialogs = new MutationObserver(sync)
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.setAttribute('data-lenis-prevent', '')
    dialogs.observe(dialog, { attributes: true, attributeFilter: ['open'] })
  }

  // Native anchor scrolling would advance the sticky hero into a different chapter.
  if (location.hash === '#signup') {
    const showSignup = () => {
      if (location.hash === '#signup') glideTo(0, true)
    }
    if (document.readyState === 'complete') showSignup()
    else window.addEventListener('load', () => requestAnimationFrame(showSignup), { once: true })
  }

  // #crew points into the sticky scene and has its own calculated position.
  for (const link of document.querySelectorAll('a[href^="#"]:not([href="#crew"])')) {
    link.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      const hash = link.hash
      const target = document.querySelector(hash)
      const signup = hash === '#signup'
      const top = signup ? 0 : target.getBoundingClientRect().top + scrollY
      if (location.hash !== hash) history.pushState(null, '', hash)
      glideTo(top, signup, () => {
        if (signup) target.querySelector('input')?.focus({ preventScroll: true })
        else if (e.detail === 0) {
          target.tabIndex = -1
          target.focus({ preventScroll: true })
        }
      })
    })
  }
}

export function glideTo(top, instant = false, onComplete) {
  if (!lenis || instant) {
    if (lenis) lenis.scrollTo(top, { immediate: true })
    else window.scrollTo({ top, behavior: 'instant' })
    onComplete?.()
    return
  }
  lenis.scrollTo(top, {
    duration: Math.min(1.22, 0.52 + Math.abs(scrollY - top) / 4700),
    easing: (t) => 1 - (1 - t) ** 4,
    onComplete,
  })
}
