// Render the existing art at build time for stationary tiles and GL startup.
// Optional tooling only: jsdom 26.1.0, lottie-web 5.13.0 and @resvg/resvg-js 2.6.2.
const { JSDOM } = require('jsdom')
const { Resvg } = require('@resvg/resvg-js')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const folder = join(__dirname, '../assets/previews')
mkdirSync(folder, { recursive: true })
const dom = new JSDOM('<body></body>')
global.window = dom.window
global.document = window.document
// The SVG renderer only needs a canvas stub for its initial feature check.
window.HTMLCanvasElement.prototype.getContext = () => ({ fillRect() {} })
const lottie = require('lottie-web/build/player/lottie_light')
function render(name, svg, width) {
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render()
  writeFileSync(join(folder, name + '.png'), image.asPng())
}
for (const name of ['zippy', 'folio', 'inky']) {
  const wrapper = document.createElement('div')
  const item = lottie.loadAnimation({
    container: wrapper,
    renderer: 'svg',
    autoplay: false,
    loop: false,
    animationData: require('../assets/lottie/' + name + '-idle.json'),
  })
  item.goToAndStop(item.totalFrames * 0.27, true)
  render(name, wrapper.querySelector('svg').outerHTML, 600)
  item.destroy()
}
dom.window.close()

// Same twilight scene as the live layout, with narrower stars on tall screens.
const stars = [
  [26, 96],
  [88, 74],
  [205, 42],
  [217, 138],
  [156, 116],
  [233, 104],
  [256, 71],
  [316, 107],
  [386, 151],
  [361, 208],
  [396, 244],
  [265, 224],
  [41, 187],
  [120, 255],
  [180, 226],
  [208, 273],
  [340, 52],
  [296, 23],
  [95, 39],
]
for (const [index, glow] of ['#FFAD65', '#67E5D9', '#FFAAAE'].entries()) {
  for (const tall of [false, true]) {
    const sky = stars
      .map(([x, y], i) => {
        const r = i % 4 === 0 ? 1.5 : 0.8
        return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * (tall ? 0.43 : 1)}" fill="#FFF8DD" opacity="${i % 3 === 0 ? 0.9 : 0.52}"/>`
      })
      .join('')
    render(
      (tall ? 'tall-' : 'sky-') + index,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 350" width="1008" height="${tall ? 1792 : 504}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="#161834"/><stop offset=".43" stop-color="#393270"/>
          <stop offset=".78" stop-color="#7961BF"/><stop offset="1" stop-color="#EDBCBF"/>
        </linearGradient>
        <radialGradient id="dawn"><stop stop-color="${glow}" stop-opacity=".96"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="420" height="350" fill="url(#sky)"/>
      <ellipse cx="333" cy="288" rx="263" ry="187" fill="url(#dawn)"/>
      <path d="M-40 219 Q156 -5 439 104 M114 350 Q287 181 434 178" fill="none" stroke="#EBDBFF" stroke-width=".75" opacity=".16"/>
      ${sky}
      <path d="M0 265 Q52 244 122 277 T259 280 Q307 272 362 250 T420 243 V350 H0Z" fill="#7866AF" opacity=".66"/>
      <path d="M0 250 Q47 256 91 279 T233 296 Q275 284 314 291 T420 263 V350 H0Z" fill="#504586"/>
      <path d="M0 281 C63 293 90 274 163 307 S331 284 420 294 V350 H0Z" fill="#30295E"/>
    </svg>`,
      tall ? 840 : 1008,
    )
  }
}
