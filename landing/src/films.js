import './films.css'

export function setupFilms(stopVoices) {
  const film = document.querySelector('#film')
  const video = film.querySelector('video')
  const error = film.querySelector('.film-error')
  const row = document.querySelector('.cinema-row')
  const [prev, next] = document.querySelectorAll('.cinema-arrows button')
  const cards = [...row.children]
  function limits() {
    prev.disabled = row.scrollLeft <= 2
    next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2
  }
  row.addEventListener('scroll', limits, { passive: true })
  new ResizeObserver(limits).observe(row)
  for (const [i, arrow] of [prev, next].entries())
    arrow.onclick = () => {
      const width = cards[1].offsetLeft - cards[0].offsetLeft
      row.scrollTo({
        left: (Math.round(row.scrollLeft / width) + (i ? 1 : -1)) * width,
        behavior: document.documentElement.classList.contains('paused') ? 'instant' : 'smooth',
      })
    }
  function play() {
    error.hidden = true
    // Leave native controls available if a browser blocks autoplay.
    video.play().catch((e) => {
      if (film.open && e.name !== 'NotAllowedError' && e.name !== 'AbortError') error.hidden = false
    })
  }
  video.onerror = () => {
    if (film.open) error.hidden = false
  }
  error.querySelector('button').onclick = () => {
    video.load()
    play()
  }
  document.querySelectorAll('[data-film]').forEach((button) => {
    button.onclick = () => {
      stopVoices()
      const id = button.dataset.film
      const path = id ? '/campus/' + id : '/film'
      film.classList.toggle('portrait', !!id)
      film.querySelector('strong').textContent =
        button.querySelector('strong')?.textContent || 'Nibloft reveal'
      const captions = document.createElement('track')
      Object.assign(captions, { kind: 'captions', label: 'English', srclang: 'en', src: path + '.vtt' })
      video.replaceChildren(captions)
      video.poster = id ? path + '.jpg' : '/cover.webp'
      video.src = path + '.mp4'
      film.showModal()
      play()
    }
  })
  film.onclose = () => {
    video.pause()
    video.removeAttribute('src')
    video.replaceChildren()
    video.load()
  }
  window.addEventListener('pagehide', () => video.pause())
}
