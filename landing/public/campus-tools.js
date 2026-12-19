function clock(minute) {
  const time = (minute + 1440) % 1440
  return (
    String(Math.floor(time / 60)).padStart(2, '0') +
    ':' +
    String(time % 60).padStart(2, '0') +
    (minute < 0 ? ' (previous day)' : minute >= 1440 ? ' (next day)' : '')
  )
}
export function schedule(data) {
  const [h, m] = data.start.split(':').map(Number)
  let at = 60 * h + m
  if (!('topics' in data)) {
    const arrive = at - Number(data.buffer),
      leave = arrive - Number(data.travel)
    return [
      [clock(leave - Number(data.ready)), 'Get ready'],
      [clock(leave), 'Leave for college'],
      [clock(arrive), 'Arrive on campus'],
      [clock(at), 'First class'],
    ]
  }
  const topics = data.topics
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const n = topics.length
  if (!n || n > 6) return 'Enter one to six topics, separated by commas.'
  const study = Number(data.minutes) - 5 * (n - 1)
  if (study < 10 * n)
    return (
      'Allow at least ' +
      (15 * n - 5) +
      ' minutes for these topics, or remove a topic. Each needs at least ten minutes.'
    )
  const rows = []
  topics.forEach((topic, i) => {
    if (i) {
      rows.push([clock(at), 'Take five minutes'])
      at += 5
    }
    rows.push([clock(at), topic])
    at += Math.floor(study / n) + (i < study % n ? 1 : 0)
  })
  rows.push([clock(at), 'Finish'])
  return rows
}

function planner(form, output) {
  form.onsubmit = (event) => {
    event.preventDefault()
    const result = schedule(Object.fromEntries(new FormData(form)))
    output.replaceChildren()
    if (typeof result === 'string') {
      output.textContent = result
      return
    }
    for (const [at, label] of result) {
      const row = document.createElement('div'),
        time = document.createElement('strong')
      time.textContent = at
      row.append(time, document.createTextNode(label))
      output.append(row)
    }
  }
  form.oninput = () => output.replaceChildren()
}

function practice(output) {
  const get = (id) => document.getElementById(id)
  const questions = [
    get('question').textContent,
    'What did you personally build in your last project?',
    'Tell me about a mistake you caught. How did you fix it?',
    'When did a teammate change your mind?',
    'Why did you choose this role?',
  ]
  let index = 0,
    interval,
    remaining = 60000,
    end
  function draw() {
    get('clock').textContent =
      remaining === 60000 ? '1:00' : '0:' + String(Math.ceil(remaining / 1000)).padStart(2, '0')
  }
  function tick() {
    remaining = Math.max(0, end - Date.now())
    draw()
    if (!remaining) {
      clearInterval(interval)
      interval = null
      get('start').textContent = 'Try again'
      output.textContent = 'Time’s up. Did you give a specific example?'
    }
  }
  get('start').onclick = () => {
    if (interval) {
      tick()
      if (!remaining) return
      clearInterval(interval)
      interval = null
      get('start').textContent = 'Resume'
    } else {
      output.textContent = ''
      end = Date.now() + (remaining || 60000)
      interval = setInterval(tick, 200)
      tick()
      get('start').textContent = 'Pause'
    }
  }
  get('next').onclick = () => {
    clearInterval(interval)
    interval = null
    remaining = 60000
    draw()
    index = (index + 1) % questions.length
    get('question').textContent = questions[index]
    get('count').textContent = 'Question ' + (index + 1) + ' of ' + questions.length
    get('next').textContent = index === questions.length - 1 ? 'Start over' : 'Next question'
    get('start').textContent = 'Start timer'
    output.textContent = ''
  }
}
if (typeof document !== 'undefined') {
  const output = document.getElementById('result')
  const form = document.querySelector('.widget form')
  if (form) planner(form, output)
  else if (document.querySelector('#interview')) practice(output)
  document.querySelector('.widget').hidden = false
}
