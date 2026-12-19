import React, { useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { motion, useMotionValue, useTransform } from 'motion/react'
import { scroll } from 'motion'

import { questions } from './content'

// Each block follows its own leading edge, so tall rooms and short FAQ rows
// both settle while their controls are in easy reach. No time-based autoplay.
function Reveal({ rise = 36, startScale = 1, distance = 0.32, children, ...props }) {
  const ref = useRef(null)
  const progress = useMotionValue(1)
  const y = useTransform(progress, [0, 1], [rise, 0])
  const opacity = useTransform(progress, [0, 0.75, 1], [0, 0.96, 1])
  const scale = useTransform(progress, [0, 1], [startScale, 1])
  useLayoutEffect(() => {
    const target = ref.current
    let value = 1
    const apply = () => {
      const still = document.documentElement.classList.contains('paused') || target.matches(':focus-within')
      progress.set(still ? 1 : value)
    }
    const cancel = scroll(
      (p, info) => {
        // Even the last footer row can finish before scrolling runs out.
        const remaining = info.y.scrollLength - info.y.current
        const t = Math.min(1, Math.max(0, p, 1 - remaining / Math.min(110, innerHeight * 0.14)))
        value = t * t * (3 - 2 * t)
        apply()
      },
      { target, offset: ['start end', 'start ' + (1 - distance)], trackContentSize: true },
    )
    document.addEventListener('motionchange', apply)
    target.addEventListener('focusin', apply)
    const blur = () => requestAnimationFrame(apply)
    target.addEventListener('focusout', blur)
    return () => {
      cancel()
      document.removeEventListener('motionchange', apply)
      target.removeEventListener('focusin', apply)
      target.removeEventListener('focusout', blur)
    }
  }, [distance, progress])
  return (
    <motion.div ref={ref} {...props} style={{ y, opacity, scale }}>
      {children}
    </motion.div>
  )
}

function Preview() {
  return (
    <div className="peek-layout">
      <div className="peek-copy">
        <Reveal rise={40} startScale={0.98}>
          <div className="kicker">In development</div>
          <h2 id="peek-title">
            Make a plan <span>together.</span>
          </h2>
        </Reveal>
        <Reveal className="peek-film" rise={28} distance={0.28}>
          <button className="watch" data-film="">
            <span data-i="Play"></span>Watch the reveal
          </button>
        </Reveal>
      </div>
      <Reveal className="ss-stage" rise={64} startScale={0.942} distance={0.43}>
        <div className="ss-window">
          <div className="rehearsal">
            <div className="room" aria-hidden="true">
              <img className="room-art" loading="lazy" src="/observatory.webp" alt="" data-current="true" />
              <img className="room-art" loading="lazy" src="/tree.webp" alt="" data-current="false" />
              <img className="room-art" loading="lazy" src="/sky.webp" alt="" data-current="false" />
              <img className="room-brand" src="/light.png" alt="" />
              <div className="preview-actor">
                <img src="/Inky.webp" alt="" />
              </div>
            </div>
            <div className="playground">
              <div className="t-tabs" role="tablist" aria-label="Choose a companion">
                <span className="t-tabs-pill" aria-hidden="true"></span>
                <button
                  className="t-tab"
                  id="tab-Inky"
                  role="tab"
                  aria-controls="conversation"
                  aria-selected="true"
                  tabIndex="0"
                >
                  <img src="/Inky.webp" alt="" />
                  Inky
                </button>
                <button
                  className="t-tab"
                  id="tab-Folio"
                  role="tab"
                  aria-controls="conversation"
                  aria-selected="false"
                  tabIndex="-1"
                >
                  <img src="/Folio.webp" alt="" />
                  Folio
                </button>
                <button
                  className="t-tab"
                  id="tab-Zippy"
                  role="tab"
                  aria-controls="conversation"
                  aria-selected="false"
                  tabIndex="-1"
                >
                  <img src="/Zippy.webp" alt="" />
                  Zippy
                </button>
              </div>
              <div id="conversation" role="tabpanel" aria-labelledby="tab-Inky">
                <div className="exchange">
                  <div className="ss-bubble-row" data-from="me">
                    <p className="ss-bubble prompt"></p>
                  </div>
                  <div className="proposal">
                    <strong className="speaker"></strong>
                    <p className="reply"></p>
                    <div className="times" role="radiogroup" aria-label="Tomorrow's reminder time">
                      <label>
                        <input type="radio" name="practice" value="4 PM" />
                        <span>4 PM</span>
                      </label>
                      <label>
                        <input type="radio" name="practice" value="6 PM" defaultChecked />
                        <span>6 PM</span>
                      </label>
                      <label>
                        <input type="radio" name="practice" value="8 PM" />
                        <span>8 PM</span>
                      </label>
                    </div>
                  </div>
                  <div className="receipt" hidden>
                    <strong className="checked">
                      <span data-i="CheckmarkCircle02"></span>Plan approved
                    </strong>
                    <div className="reminder">
                      <strong></strong>
                      <p></p>
                    </div>
                  </div>
                </div>
                <button className="try-plan">
                  <span data-i="Tick02"></span>Approve plan
                </button>
                <p className="demo-note">Preview only. No reminder will be sent.</p>
                <div className="announcement" role="status"></div>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  )
}
function Questions() {
  return (
    <div className="questions">
      <Reveal className="ask-folio" rise={50} startScale={0.94}>
        <div className="kicker">FAQs</div>
        <h2 id="faq-title">
          Got <span>questions?</span>
        </h2>
        <div className="reader" aria-hidden="true">
          <div className="reader-art">
            <img src="/Folio.webp" loading="lazy" alt="" />
          </div>
        </div>
      </Reveal>
      <div className="faq-list">
        {questions.map(([q, a], i) => (
          <Reveal
            className="question t-acc"
            key={q}
            data-open={i === 0 ? 'true' : 'false'}
            rise={32}
            distance={0.26}
          >
            <h3>
              <button aria-expanded={i === 0} aria-controls={'answer-' + i}>
                {q}
                <span className="t-acc-chevron">
                  <span data-i="ArrowDown02" />
                </span>
              </button>
            </h3>
            <div className="t-acc-panel" id={'answer-' + i} aria-hidden={i !== 0}>
              <div className="t-acc-panel-inner">
                <p>{a}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  )
}
function Join() {
  return (
    <>
      <div className="floating" aria-hidden="true"></div>
      <div className="visitors" role="group" aria-label="Play with the companions"></div>
      <div className="close-copy">
        <Reveal rise={56} startScale={0.94}>
          <h2 id="join-title">
            Meet you
            <br />
            <span>in the loft.</span>
          </h2>
        </Reveal>
        <Reveal rise={34}>
          <p>Join the waitlist and we’ll email you when Nibloft opens its doors.</p>
        </Reveal>
        <Reveal rise={38} startScale={0.96} distance={0.27}>
          <div className="signup"></div>
          <button className="privacy" data-privacy="">
            <span data-i="LockKeyhole"></span>How we use your email
          </button>
        </Reveal>
      </div>
    </>
  )
}
function Footer() {
  return (
    <>
      <Reveal className="footer-main" rise={36} distance={0.22}>
        <div className="signoff">
          <a className="brand" href="#home">
            <img src="/light.png" alt="Nibloft home" />
          </a>
          <p>Your AI companion for student life.</p>
        </div>
        <nav aria-label="Footer">
          <a href="#crew">Meet the crew</a>
          <a href="#duo">Lumi &amp; Dash</a>
          <a href="#peek">Sneak peek</a>
          <a href="#stories">Campus stories</a>
          <a href="#student-tools">Free tools</a>
          <a href="#plans">Plans</a>
          <a href="#faq">FAQs</a>
          <button data-film="">
            <span data-i="Play"></span>Watch film
          </button>
        </nav>
        <a className="to-top" href="#home" aria-label="Back to top" title="Back to top">
          <span data-i="ArrowUp02"></span>
        </a>
      </Reveal>
      <Reveal className="post-road" rise={16} distance={0.15}>
        <button className="post-rider" aria-label="Replay the delivery ride with Zippy" title="Ride again">
          <img src="/Zippy.webp" alt="" />
        </button>
      </Reveal>
      <Reveal className="colophon" rise={14} distance={0.09}>
        <small>© 2026 Nibloft</small>
        <small className="maker">
          Built by{' '}
          <a href="https://www.shivammer.me/" target="_blank" rel="noopener noreferrer">
            Shivam Singh Mer <span data-i="ArrowUp02" />
          </a>
        </small>
        <button data-sound="" aria-label="Sound effects" hidden></button>
        <button data-privacy="">Privacy</button>
      </Reveal>
    </>
  )
}

export function mountSections() {
  // Commit the section hosts before binding the existing voice, WebGL, form and film controls.
  flushSync(() => {
    for (const [selector, Component] of [
      ['#peek', Preview],
      ['#faq', Questions],
      ['#join', Join],
      ['footer', Footer],
    ]) {
      createRoot(document.querySelector(selector)).render(<Component />)
    }
  })
}
