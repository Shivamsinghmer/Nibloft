// Only the public site can opt into this web stream. No native app events.
export const id = 'G-66C1HX27BV'
const pref = 'nibloft.webAnalytics.v1'
const host = 'nibloft.shivammer.me'
export function pageInfo(canonical, referrer) {
  const url = new URL(canonical)
  if (url.origin !== 'https://' + host) return null
  let source = ''
  try {
    const ref = new URL(referrer)
    if (ref.protocol === 'https:') source = ref.origin + '/'
  } catch {
    /* No referring page. */
  }
  return { page_location: url.origin + url.pathname, page_referrer: source }
}

export function setup(win, doc) {
  if (win.location.origin !== 'https://' + host) return
  const canonical = doc.querySelector('link[rel=canonical]')?.href
  if (!canonical) return
  const page = pageInfo(canonical, doc.referrer)
  if (!page) return
  const blocked = win.navigator.globalPrivacyControl === true || win.navigator.doNotTrack === '1'
  const read = () => {
    try {
      return win.localStorage.getItem(pref)
    } catch {
      return null
    }
  }
  const box = doc.createElement('section')
  box.className = 'measure-choice'
  box.setAttribute('aria-label', 'Optional website analytics')
  box.innerHTML =
    '<p>Help improve Nibloft? Adults can allow Google Analytics cookies to count visits and successful waitlist submissions. We don’t share your form answers with Analytics.</p><div><button type="button">No thanks</button><button type="button">Allow · 18+</button></div>'
  const [decline, allow] = box.querySelectorAll('button')
  let enabled = false
  function enable() {
    if (blocked || enabled) return
    enabled = true
    win.dataLayer = win.dataLayer || []
    function gtag() {
      win.dataLayer.push(arguments)
    }
    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted',
    })
    gtag('js', new Date())
    gtag('config', id, {
      ...page,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: host,
      cookie_expires: 7776000,
    })
    gtag('event', 'page_view', { ...page, send_to: id })
    const tag = doc.createElement('script')
    tag.async = true
    tag.referrerPolicy = 'no-referrer'
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
    doc.head.append(tag)
    win.addEventListener(
      'nibloft:waitlist-accepted',
      () => {
        if (enabled) gtag('event', 'generate_lead', { ...page, send_to: id })
      },
      { once: true },
    )
  }
  function disable() {
    if (!enabled) return
    enabled = false
    win['ga-disable-' + id] = true
    for (const key of ['_ga', '_ga_' + id.slice(2)]) {
      doc.cookie = key + '=; Max-Age=0; Path=/; Domain=' + host + '; Secure; SameSite=Lax'
    }
    win.location.reload()
  }
  function choose(yes) {
    box.hidden = true
    try {
      win.localStorage.setItem(pref, yes ? 'yes' : 'no')
    } catch {
      /* session choice only */
    }
    if (yes) enable()
    else disable()
  }
  decline.onclick = () => choose(false)
  allow.onclick = () => choose(true)
  if (blocked) {
    box.querySelector('p').textContent = 'Your browser’s privacy preference keeps website analytics off.'
    allow.hidden = true
    decline.textContent = 'Close'
  }
  const saved = read()
  box.hidden = blocked || saved === 'yes' || saved === 'no'
  doc.body.append(box)
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-measure]')) {
      doc.querySelector('dialog[open]')?.close()
      box.hidden = false
      decline.focus({ preventScroll: true })
    }
  })
  win.addEventListener('storage', (e) => {
    if ((e.key === pref || e.key === null) && read() !== 'yes') disable()
  })
  win.addEventListener('pageshow', (e) => {
    if (e.persisted && read() !== 'yes') disable()
  })
  if (saved === 'yes') enable()
}
if (typeof window !== 'undefined') setup(window, document)
