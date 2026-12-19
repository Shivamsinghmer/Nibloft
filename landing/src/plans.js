import { marketFlag } from '../../src/services/marketFlags.ts'
import preview from '../../src/data/preview-prices.json'
import { icon } from './icons'
import './plans.css'

export function setupPlans() {
  const panel = document.querySelector('#plans')
  const region = marketPicker(panel, () => update(true))
  const symbols = ['Message01', 'Voice', 'UserGroup', 'Stars', 'Message01', 'Voice', 'Image02', 'Stars']
  panel.querySelectorAll('li').forEach((row, i) => row.insertAdjacentHTML('afterbegin', icon(symbols[i])))
  const buttons = panel.querySelectorAll('[data-cycle]')
  let cycle = 0
  function update(motion = false) {
    const bar = panel.querySelector('.cycle-switch')
    bar.style.setProperty('--slide', buttons[cycle].offsetLeft + 'px')
    bar.style.setProperty('--length', buttons[cycle].offsetWidth + 'px')
    if (motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const price of panel.querySelectorAll('.premium .plan-price, .premium .plan-cast')) {
        price.getAnimations().forEach((a) => a.cancel())
        price.animate(
          [
            { opacity: 0.6, transform: 'translateY(6px) scale(.98)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' },
          ],
          { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      }
    }
    const prices = preview[region.value] ?? preview.IN
    buttons.forEach((button) =>
      button.setAttribute('aria-pressed', String(Number(button.dataset.cycle) === cycle)),
    )
    panel.querySelector('.plan-price').textContent = prices[0].replace(/[0-9.,]+$/, '0')
    panel.querySelector('.premium b').textContent = prices[cycle]
    panel.querySelector('.premium .plan-price span').textContent = cycle ? '/ year' : '/ month'
  }
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      cycle = Number(button.dataset.cycle)
      update(true)
    }),
  )
  new ResizeObserver(() => update()).observe(panel.querySelector('.cycle-switch'))
  update()
}

function marketPicker(panel, onChange) {
  const container = panel.querySelector('.market')
  const trigger = container.querySelector('button')
  const list = container.querySelector('[role=listbox]')
  const value = trigger.querySelector('.market-value')
  const regions = [
    ['IN', 'India', 'INR'],
    ['US', 'United States', 'USD'],
    ['GB', 'United Kingdom', 'GBP'],
    ['EU', 'Europe', 'EUR'],
    ['AE', 'United Arab Emirates', 'AED'],
  ]
  const model = { value: 'IN' }
  const flag = trigger.querySelector('.market-flag')
  flag.innerHTML = marketFlag('IN')
  const choices = regions.map(([code, name, currency], i) => {
    const option = document.createElement('button')
    option.type = 'button'
    option.role = 'option'
    option.tabIndex = -1
    option.dataset.market = code
    option.setAttribute('aria-selected', String(i === 0))
    option.innerHTML =
      '<span aria-hidden="true" class="market-flag">' +
      marketFlag(code) +
      '</span><b>' +
      currency +
      '</b><span>' +
      name +
      '</span>' +
      icon('Tick02')
    option.addEventListener('click', () => {
      model.value = code
      flag.innerHTML = marketFlag(code)
      value.textContent =
        (code === 'AE' ? 'UAE' : code === 'GB' ? 'UK' : code === 'US' ? 'US' : name) + ' · ' + currency
      trigger.setAttribute('aria-label', 'Price region, ' + name + ' ' + currency)
      for (const other of choices) other.setAttribute('aria-selected', String(other === option))
      close(true)
      onChange()
    })
    list.append(option)
    return option
  })
  trigger.setAttribute('aria-label', 'Price region, India INR')
  function close(restore) {
    list.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    if (restore) trigger.focus({ preventScroll: true })
  }
  function move(index) {
    const el = choices[(index + choices.length) % choices.length]
    el.focus({ preventScroll: true })
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop
    if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight
  }
  function open() {
    list.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    const rect = trigger.getBoundingClientRect()
    const above = innerHeight - rect.bottom < 290 && rect.top > innerHeight - rect.bottom
    list.classList.toggle('above', above)
    list.style.maxHeight = Math.max(90, (above ? rect.top : innerHeight - rect.bottom) - 20) + 'px'
    move(regions.findIndex(([code]) => code === model.value))
  }
  trigger.onclick = () => (list.hidden ? open() : close(false))
  container.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') return close(false)
    if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault()
      close(true)
      return
    }
    const i = choices.indexOf(document.activeElement)
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    if (list.hidden) open()
    if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(choices.length - 1)
    else if (i !== -1) move(i + (e.key === 'ArrowDown' ? 1 : -1))
  })
  list.setAttribute('data-lenis-prevent', '')
  document.addEventListener('pointerdown', (e) => {
    if (!container.contains(e.target)) close(false)
  })
  document.addEventListener('focusin', (e) => {
    if (!container.contains(e.target)) close(false)
  })
  return model
}
