import { cue } from './sounds'
import { animate } from 'motion/mini'
import { icon } from './icons'

const plans = [
  {
    name: 'Inky',
    actions: ['hearts', 'idea', 'approved'],
    question: 'Can we practise my presentation tomorrow?',
    reply: 'Of course. What time works for you?',
    reminder: 'Let’s try your opening line together.',
  },
  {
    name: 'Folio',
    actions: ['pages', 'story', 'graduate'],
    question: 'Can we start a story together tomorrow?',
    reply: 'I’ll bring the plot twist. What time?',
    reminder: 'Ready to write the first scene?',
  },
  {
    name: 'Zippy',
    actions: ['quiz', 'sprint', 'trophy'],
    question: 'I need a break. Quick game tomorrow?',
    reply: 'You’re on! When should we play?',
    reminder: 'Game time! Let’s play a lightning round.',
  },
]

export function setupPreview() {
  const stage = document.querySelector('.rehearsal')
  const find = (selector) => stage.querySelector(selector)
  const tabs = [...stage.querySelectorAll('.t-tab')]
  const rooms = [...stage.querySelectorAll('.room-art')]
  const pill = find('.t-tabs-pill')
  const button = find('.try-plan')
  const status = find('.announcement')
  let current = 0,
    approved = false
  const effect = (element, frames, duration) => {
    if (document.documentElement.classList.contains('paused')) return
    animate(element, frames, { duration, ease: [0.21, 0.78, 0.21, 1] })
  }
  function react(step) {
    stage.dispatchEvent(new CustomEvent('planchange', { detail: plans[current].actions[step] }))
  }
  function movePill(resize = false) {
    const tab = tabs[current]
    if (resize) pill.style.transition = 'none'
    pill.style.transform = 'translateX(' + tab.offsetLeft + 'px)'
    pill.style.width = tab.offsetWidth + 'px'
    if (resize) {
      void pill.offsetWidth
      pill.style.removeProperty('transition')
    }
  }
  function render(enter = true) {
    const plan = plans[current]
    find('.prompt').textContent = plan.question
    find('.speaker').textContent = plan.name
    find('.reply').textContent = plan.reply
    find('.proposal').hidden = approved
    find('.receipt').hidden = !approved
    if (approved) {
      const time = find('input:checked').value
      find('.reminder strong').textContent = plan.name + ' · Tomorrow at ' + time
      find('.reminder p').textContent = plan.reminder
    }
    status.textContent = approved ? 'Plan approved. ' + find('.reminder strong').textContent : ''
    button.innerHTML = approved ? icon('Refresh') + 'Try again' : icon('Tick02') + 'Approve plan'
    if (enter) {
      react(approved ? 2 : 0)
      effect(
        find(approved ? '.receipt' : '.proposal'),
        { opacity: [0, 1], translate: ['0 12px', '0 0'] },
        0.35,
      )
      effect(button.querySelector('svg'), { scale: [0.6, 1], opacity: [0, 1] }, 0.26)
    }
  }
  function switchTo(index) {
    if (index === current) return
    const direction = Math.sign(index - current)
    current = index
    cue(plans[index].name)
    approved = false
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1
      tab.setAttribute('aria-selected', String(i === index))
      rooms[i].dataset.current = String(i === index)
    })
    find('#conversation').setAttribute('aria-labelledby', tabs[index].id)
    find('.preview-actor img').src = '/' + plans[index].name + '.webp'
    movePill()
    render()
    effect(find('.prompt'), { opacity: [0, 1], translate: ['12px 0', '0 0'] }, 0.3)
    effect(find('.preview-actor'), { translate: [direction * 28 + 'px 0', '0 0'], scale: [0.86, 1] }, 0.42)
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => switchTo(i)
    tab.onkeydown = (event) => {
      const count = tabs.length
      const next = {
        ArrowRight: (i + 1) % count,
        ArrowLeft: (i + count - 1) % count,
        Home: 0,
        End: count - 1,
      }[event.key]
      if (next === undefined) return
      event.preventDefault()
      tabs[next].focus({ preventScroll: true })
      switchTo(next)
    }
  })
  find('.times').onclick = (event) => {
    if (event.target.matches('input')) cue('select')
  }
  find('.times').onchange = () => react(1)
  button.onclick = () => {
    approved = !approved
    cue(approved ? 'approve' : 'collapse')
    render()
  }
  render(false)
  new ResizeObserver(() => movePill(true)).observe(find('.t-tabs'))
}
