// Draw the same five flags without emoji or third-party requests on web and Android.
const repeat = (n: number, point: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => point(i)).join('')
const point = (x: number, y: number) => x.toFixed(2) + ' ' + y.toFixed(2)
const star = (x: number, y: number, r: number) =>
  'M' +
  repeat(10, (i) => {
    const angle = (i * Math.PI) / 5,
      radius = i % 2 ? r * 0.382 : r
    return point(x + Math.sin(angle) * radius, y - Math.cos(angle) * radius) + ' '
  }) +
  'Z'
const stripes = repeat(7, (i) => 'M0 ' + ((i * 120) / 13).toFixed(2) + 'h90v4.62H0Z')
const stars = repeat(9, (i) =>
  repeat(i % 2 ? 5 : 6, (j) => star((j + 0.5 + (i % 2) * 0.5) * 6.6, (i + 1) * 3.22, 1.32)),
)
const spokes = repeat(
  24,
  (i) => 'M45 30L' + point(9 * Math.sin((i * Math.PI) / 12) + 45, 9 * Math.cos((i * Math.PI) / 12) + 30),
)
const ring = repeat(12, (i) =>
  star(45 + 20 * Math.sin((i * Math.PI) / 6), 30 + 20 * Math.cos((i * Math.PI) / 6), 3.45),
)
const artwork = {
  IN:
    '<path fill="#ff9933" d="M0 0H90V20H0Z"/><path fill="#138808" d="M0 40H90V60H0Z"/><circle cx="45" cy="30" r="9" fill="none" stroke="#000080" stroke-width="1.4"/><path stroke="#000080" stroke-width=".77" d="' +
    spokes +
    '"/><circle cx="45" cy="30" r="2" fill="#000080"/>',
  US:
    '<path fill="#B22234" d="' +
    stripes +
    '"/><path fill="#243873" d="M0 0H39.6V32.31H0Z"/><path fill="white" d="' +
    stars +
    '"/>',
  GB: '<path fill="#012169" d="M0 0H90V60H0Z"/><path stroke="white" stroke-width="12" d="M0 0L90 60M0 60L90 0"/><path fill="#C8102E" d="M0 0L45 30H37.8L0 4.8ZM90 60L45 30H52.2L90 55.2ZM90 0L45 30H37.8L82.8 0ZM0 60L45 30H52.2L7.2 60Z"/><path stroke="white" stroke-width="20" d="M45 0V60M0 30H90"/><path stroke="#C8102E" stroke-width="12" d="M45 0V60M0 30H90"/>',
  EU: '<path fill="#003399" d="M0 0H90V60H0Z"/><path fill="#ffcc00" d="' + ring + '"/>',
  AE: '<path fill="#00732f" d="M0 0H90V20H0Z"/><path fill="#111" d="M0 40H90V60H0Z"/><path fill="#f00" d="M0 0H23V60H0Z"/>',
}
export function marketFlag(code: keyof typeof artwork) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><path fill="white" d="M0 0H90V60H0Z"/>' +
    artwork[code] +
    '</svg>'
  )
}
