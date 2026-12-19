// Bake small, independently movable rigid pieces. Dimensions are in stage
// coordinates. The app needs only the packed meshes, never Three.js.
import {
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
  ExtrudeGeometry,
  Shape,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { sculpt } from '../src/three/sculpt.ts'

const ink = 0x0b0830,
  navy = 0x111769,
  white = 0xfffaff,
  gold = 0xff9204,
  lemon = 0xffea39,
  red = 0xff1034,
  coral = 0xff3712,
  pink = 0xff368e,
  blue = 0x1155fb,
  sky = 0x27dcff,
  mint = 0x0af5ab,
  green = 0x039651,
  lilac = 0x7020ef,
  wood = 0xaa420e
const sides = [-1, 1]
export function kits() {
  const all = { Zippy: {}, Folio: {}, Inky: {}, Lumi: {}, Dash: {} }
  let kit, mesh
  function item(key) {
    mesh = sculpt()
    kit[key] = mesh.batches.body
  }
  function add(g, c, x, y, z, a = 0) {
    mesh.bake(g.rotateZ(a).translate(x, y, z), c)
  }
  function oval(c, x, y, z, w, h = w, d = w, a = 0) {
    add(new SphereGeometry(1, 16, 10).scale(w, h, d), c, x, y, z, a)
  }
  function block(c, x, y, z, w, h, d, a = 0) {
    add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.23), c, x, y, z, a)
  }
  function ring(c, x, y, z, r, t, tilt = 0, a = 0) {
    add(new TorusGeometry(r, t, 8, 32).rotateX(tilt), c, x, y, z, a)
  }
  function cup(c, x, y, z, top, base, h, a = 0) {
    add(new CylinderGeometry(top, base, h, 24), c, x, y, z, a)
  }
  function line(c, r, ...points) {
    mesh.bake(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 16, r, 6), c)
  }
  function shape(c, x, y, z, points, d = 0.025) {
    const path = new Shape()
    points.forEach(([u, v], i) => (i ? path.lineTo(u, v) : path.moveTo(u, v)))
    path.closePath()
    add(
      new ExtrudeGeometry(path, {
        depth: d,
        bevelSegments: 2,
        bevelSize: 0.006,
        bevelThickness: 0.006,
      }).translate(0, 0, -d / 2),
      c,
      x,
      y,
      z,
    )
  }
  function star(c, x, y, z, r, n = 5) {
    shape(
      c,
      x,
      y,
      z,
      Array.from({ length: 2 * n }, (_, i) => [
        Math.sin((i * Math.PI) / n) * r * (i % 2 ? 0.45 : 1),
        Math.cos((i * Math.PI) / n) * r * (i % 2 ? 0.45 : 1),
      ]),
    )
  }
  function wheel(x, y, z, r) {
    oval(ink, x, y, z, r, r, 0.056)
    oval(gold, x, y, z + 0.046, 0.63 * r, 0.63 * r, 0.02)
    oval(white, x, y, z + 0.065, 0.28 * r, 0.28 * r, 0.01)
  }
  for (kit of Object.values(all)) {
    item('spark')
    star(lemon, 0, 0, 0, 0.09, 4)
  }
  kit = all.Zippy
  item('board')
  block(navy, 0, 0, 0, 1.02, 0.085, 0.26)
  block(mint, 0, -0.028, 0.02, 1.04, 0.048, 0.27)
  for (const i of sides) {
    block(mint, 0.53 * i, 0.009, 0, 0.19, 0.066, 0.265, 0.43 * i)
    block(navy, 0.36 * i, -0.08, 0, 0.15, 0.09, 0.14)
    wheel(0.36 * i, -0.115, 0.08, 0.087)
  }
  star(gold, 0, -0.012, 0.16, 0.07)
  item('camera')
  block(gold, 0, 0, 0, 0.67, 0.414, 0.18)
  block(coral, 0, -0.07, 0.02, 0.675, 0.212, 0.18)
  block(ink, 0.193, 0.21, 0, 0.104, 0.068, 0.1)
  block(navy, -0.19, 0.17, 0.069, 0.168, 0.138, 0.107)
  block(white, -0.19, 0.17, 0.125, 0.124, 0.073, 0.02)
  for (const [i, c] of [white, ink, blue, navy].entries())
    oval(c, 0.023, 0, 0.12 + i * 0.035, 0.178 - 0.032 * i, 0.178 - 0.032 * i, 0.042)
  oval(white, -0.006, 0.049, 0.263, 0.027)
  oval(red, 0.247, 0.108, 0.1, 0.029)
  item('photo')
  block(white, 0, 0, 0, 0.31, 0.366, 0.024)
  block(sky, 0, 0.025, 0.019, 0.257, 0.25, 0.02)
  oval(lemon, 0.073, 0.092, 0.04, 0.034)
  shape(green, 0, 0, 0.047, [
    [-0.12, -0.09],
    [-0.053, 0.035],
    [0.015, -0.037],
    [0.073, 0.007],
    [0.12, -0.09],
  ])
  item('bow')
  line(lilac, 0.036, [-0.11, -0.41, 0], [0.036, -0.23, 0], [0.08, 0, 0], [0.036, 0.23, 0], [-0.11, 0.41, 0])
  block(gold, 0.076, 0, 0, 0.082, 0.184, 0.089)
  for (const i of sides) oval(lemon, -0.11, 0.41 * i, 0, 0.042)
  item('string')
  block(white, 0, 0, 0, 0.014, 0.47, 0.014)
  item('arrow')
  block(wood, -0.21, 0, 0, 0.44, 0.029, 0.035)
  shape(sky, -0.43, 0, 0, [
    [-0.04, 0.047],
    [0.02, 0.047],
    [0.072, 0],
    [0.02, -0.047],
    [-0.04, -0.047],
    [0, 0],
  ])
  shape(gold, 0, 0, 0, [
    [-0.07, 0.065],
    [0.06, 0],
    [-0.07, -0.065],
  ])
  item('target')
  for (const [i, c] of [red, white, red, white, gold].entries())
    oval(c, 0, 0, 0.024 * i, 0.238 - 0.047 * i, 0.238 - 0.047 * i, 0.048)
  item('hoop')
  block(white, 0.036, 0.125, -0.136, 0.43, 0.291, 0.051)
  block(red, 0.036, 0.11, -0.107, 0.222, 0.155, 0.018)
  block(white, 0.036, 0.11, -0.096, 0.18, 0.116, 0.013)
  for (let i = -2; i <= 2; i++) {
    line(white, 0.008, [i * 0.088, 0, 0], [i * 0.069, -0.119, 0.05], [i * 0.059, -0.236, 0])
  }
  for (const i of [1, 2]) ring(white, 0, -0.108 * i, 0, 0.17 - i * 0.022, 0.009, 1.35)
  ring(coral, 0, 0, 0, 0.196, 0.024, 1.32)
  item('basketball')
  oval(coral, 0, 0, 0, 0.122)
  for (const a of [0, 1.57]) ring(ink, 0, 0, 0, 0.121, 0.006, 1.57, a)
  for (const i of sides)
    add(new TorusGeometry(0.096, 0.005, 6, 28).rotateY(Math.PI / 2), ink, i * 0.076, 0, 0)
  item('trophy')
  for (const i of sides) ring(gold, 0.179 * i, 0.14, 0, 0.119, 0.031)
  cup(gold, 0, -0.083, 0, 0.046, 0.125, 0.195)
  oval(gold, 0, 0.088, 0, 0.18, 0.158, 0.18)
  cup(gold, 0, 0.182, 0, 0.215, 0.174, 0.179)
  ring(lemon, 0, 0.264, 0, 0.206, 0.024, 1.57)
  block(navy, 0, -0.21, 0, 0.35, 0.12, 0.228)
  block(lemon, 0, -0.21, 0.119, 0.182, 0.065, 0.02)
  star(lemon, 0, 0.14, 0.199, 0.088)
  for (const [i, c] of [red, mint, lemon].entries()) {
    item('ribbon' + i)
    block(c, 0, 0, 0, 0.041, 0.1, 0.01)
  }
  kit = all.Folio
  for (const [i, c] of [lilac, mint, coral].entries()) {
    item('book' + i)
    block(c, 0, 0, 0, 0.51, 0.126, 0.28)
    block(white, 0.016, 0, 0.033, 0.49, 0.077, 0.236)
    block(gold, -0.179, 0, 0.159, 0.052, 0.103, 0.018)
  }
  item('lens')
  block(wood, 0.2, -0.31, 0, 0.099, 0.35, 0.101, 0.59)
  block(gold, 0.139, -0.217, 0.01, 0.105, 0.072, 0.107, 0.59)
  ring(navy, 0, 0, 0, 0.226, 0.045)
  ring(gold, 0, 0, 0.036, 0.223, 0.019)
  line(white, 0.016, [-0.155, 0.058, 0.03], [-0.118, 0.124, 0.03], [-0.065, 0.16, 0.03])
  item('foot')
  oval(ink, 0, 0, 0, 0.063, 0.052, 0.024)
  for (const i of [-1, 0, 1])
    oval(ink, i * 0.058, 0.066 - 0.018 * Math.abs(i), 0, 0.024, 0.032, 0.021, -0.43 * i)
  item('flask')
  cup(sky, 0, 0.149, 0, 0.085, 0.085, 0.251)
  ring(white, 0, 0.27, 0, 0.087, 0.022, 1.57)
  oval(mint, 0, -0.096, 0, 0.231, 0.215, 0.231)
  ring(green, 0, -0.092, 0, 0.224, 0.012, 1.56)
  for (const i of [-1, 0, 1]) block(white, -0.091, -0.106 + 0.049 * i, 0.214, i ? 0.06 : 0.096, 0.015, 0.017)
  oval(white, 0.113, 0.014, 0.154, 0.031, 0.062, 0.02, 0.53)
  item('foam')
  oval(lemon, 0, 0, 0, 0.07)
  oval(white, -0.02, 0.028, 0.058, 0.018)
  item('plane')
  shape(white, 0, 0, 0, [
    [-0.249, 0.155],
    [0.291, 0.023],
    [-0.194, -0.053],
  ])
  shape(blue, 0, 0, 0.02, [
    [-0.194, -0.053],
    [0.291, 0.023],
    [-0.132, -0.185],
  ])
  shape(sky, 0, 0, 0.04, [
    [-0.123, -0.021],
    [0.291, 0.023],
    [-0.036, -0.138],
  ])
  item('piano')
  block(navy, 0, 0, 0, 1.22, 0.32, 0.17)
  for (let i = -5; i <= 5; i++) {
    block(white, 0.104 * i, -0.01, 0.099, 0.097, 0.246, 0.049)
    if (![-2, 1, 5].includes(i)) block(ink, 0.104 * i + 0.051, 0.044, 0.127, 0.058, 0.153, 0.055)
  }
  item('note')
  oval(pink, -0.041, -0.072, 0, 0.079, 0.052, 0.044, 0.43)
  block(pink, 0.016, 0.034, 0, 0.035, 0.217, 0.037)
  block(gold, 0.075, 0.112, 0, 0.143, 0.059, 0.041, -0.32)
  item('key')
  block(gold, 0, 0, 0, 0.092, 0.134, 0.035)
  kit = all.Inky
  item('planet')
  oval(coral, 0, 0, 0, 0.171)
  ring(gold, 0, 0, 0, 0.231, 0.036, 1.19, 0.37)
  ring(lemon, 0, 0, 0, 0.281, 0.01, 1.19, 0.37)
  item('moon')
  oval(white, 0, 0, 0, 0.107)
  for (const i of sides) oval(0x766da1, 0.034 * i, 0.046 * i, 0.087, 0.031, 0.021, 0.01, -0.5)
  item('scope')
  for (const i of sides) block(wood, 0.108 * i, -0.29, 0, 0.041, 0.561, 0.043, 0.43 * i)
  oval(gold, 0, -0.055, 0, 0.083)
  item('tube')
  for (const [i, c] of [navy, blue, navy, gold, sky].entries())
    cup(c, (i - 1) * 0.159, 0, 0, 0.055 + i * 0.021, 0.055 + i * 0.021, i === 4 ? 0.05 : 0.18, 1.57)
  item('hat')
  cup(ink, 0, -0.127, 0, 0.213, 0.17, 0.281)
  cup(red, 0, -0.071, 0, 0.216, 0.201, 0.078)
  oval(navy, 0, 0, 0, 0.313, 0.046, 0.224)
  star(gold, 0, -0.071, 0.214, 0.052)
  item('rabbit')
  for (const i of sides) {
    oval(white, i * 0.073, 0.187, 0, 0.061, 0.162, 0.048, -i * 0.18)
    oval(pink, i * 0.073, 0.187, 0.036, 0.029, 0.113, 0.022, -i * 0.18)
  }
  oval(white, 0, 0, 0, 0.172, 0.145, 0.109)
  for (const i of sides) oval(ink, i * 0.058, 0.016, 0.103, 0.013, 0.023, 0.012)
  oval(pink, 0, -0.019, 0.11, 0.022, 0.017, 0.011)
  item('wand')
  block(ink, 0, 0, 0, 0.044, 0.52, 0.04)
  block(white, 0, 0.237, 0, 0.046, 0.089, 0.046)
  item('saucer')
  oval(sky, 0, 0.053, 0, 0.215, 0.16, 0.18)
  oval(lilac, 0, 0, 0, 0.395, 0.096, 0.255)
  for (let i = -2; i <= 2; i++) oval(lemon, 0.137 * i, -0.009, 0.253 - 0.028 * i * i, 0.03)
  item('beam')
  cup(sky, 0, 0, 0, 0.165, 0.54, 1.17)
  item('deck')
  block(navy, 0, 0, 0, 1.26, 0.362, 0.127)
  for (const i of sides) {
    ring(mint, 0.394 * i, 0, 0.081, 0.148, 0.015)
    for (let j = 0; j < 3; j++)
      block([red, gold, blue][j], i * 0.112, 0.096 * (j - 1), 0.081, 0.132, 0.055, 0.035)
  }
  item('disc')
  oval(ink, 0, 0, 0, 0.135, 0.135, 0.027)
  oval(pink, 0, 0, 0.023, 0.065, 0.065, 0.013)
  block(white, 0, 0.096, 0.025, 0.02, 0.05, 0.01)

  kit = all.Lumi
  item('butterfly')
  for (const i of sides) {
    oval(lilac, i * 0.09, 0.063, 0, 0.082, 0.141, 0.032, -i * 0.68)
    oval(pink, i * 0.09, 0.063, 0.027, 0.051, 0.103, 0.021, -i * 0.68)
    oval(sky, i * 0.08, -0.075, 0, 0.071, 0.079, 0.028, i * 0.33)
    oval(white, i * 0.138, 0.119, 0.044, 0.023)
    line(ink, 0.007, [0, 0, 0], [i * 0.015, 0.1, 0], [i * 0.053, 0.139, 0])
  }
  oval(ink, 0, 0, 0.038, 0.025, 0.103, 0.031)
  item('pot')
  cup(coral, 0, 0, 0, 0.18, 0.126, 0.218)
  cup(gold, 0, 0.085, 0, 0.203, 0.201, 0.073)
  star(lemon, 0, -0.022, 0.155, 0.061)
  item('flower')
  line(green, 0.021, [0, -0.225, 0], [-0.031, -0.014, 0], [0, 0.228, 0])
  for (const i of sides) oval(mint, i * 0.074, -0.031 + i * 0.052, 0, 0.123, 0.052, 0.037, i * 0.63)
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * Math.PI) / 7
    oval(pink, Math.sin(a) * 0.119, 0.235 + Math.cos(a) * 0.119, 0, 0.064, 0.096, 0.049, -a)
  }
  oval(lemon, 0, 0.235, 0.048, 0.098, 0.098, 0.056)
  item('can')
  cup(sky, 0, 0, 0, 0.14, 0.14, 0.215)
  ring(navy, -0.141, 0, 0, 0.084, 0.02)
  block(sky, 0.188, 0.04, 0, 0.217, 0.058, 0.057, 0.73)
  block(blue, 0.267, 0.123, 0, 0.058, 0.133, 0.109, 0.73)
  item('loop')
  block(pink, 0, -0.166, 0, 0.039, 0.279, 0.04)
  ring(gold, 0, 0.079, 0, 0.133, 0.025)
  item('bubble')
  ring(sky, 0, 0, 0, 0.143, 0.014)
  line(pink, 0.012, [-0.143, 0, 0.005], [-0.11, -0.098, 0.005], [0, -0.144, 0.005], [0.091, -0.112, 0.005])
  line(white, 0.017, [-0.091, 0.049, 0.025], [-0.076, 0.076, 0.025], [-0.047, 0.092, 0.025])
  oval(white, 0.064, -0.076, 0.012, 0.015)
  item('snow')
  oval(white, 0, 0, 0, 0.239)
  for (const i of sides) {
    block(wood, i * 0.226, 0.073, 0, 0.223, 0.025, 0.026, i * 0.55)
    oval(ink, 0, 0.065 * i, 0.227, 0.019)
  }
  item('snowHead')
  oval(white, 0, 0, 0, 0.189)
  ring(red, 0, -0.138, 0, 0.159, 0.039, 1.57)
  block(red, 0.092, -0.211, 0.177, 0.07, 0.178, 0.04, 0.23)
  for (const i of sides) oval(ink, 0.065 * i, 0.028, 0.175, 0.019, 0.023, 0.016)
  cup(coral, -0.062, -0.018, 0.198, 0.003, 0.039, 0.167, 1.36)
  oval(blue, 0, 0.121, 0, 0.192, 0.143, 0.184)
  ring(sky, 0, 0.101, 0, 0.185, 0.024, 1.57)
  oval(white, 0, 0.275, 0, 0.051)
  item('umbrella')
  line(
    gold,
    0.024,
    [-0.167, -0.834, 0],
    [-0.124, -0.906, 0],
    [-0.024, -0.886, 0],
    [0, -0.741, 0],
    [0, 0.368, 0],
  )
  add(new SphereGeometry(0.54, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.56, 0.5), pink, 0, 0, 0)
  for (let i = -2; i <= 2; i++) oval(i % 2 ? gold : pink, 0.206 * i, 0, 0.163, 0.123, 0.068, 0.127)
  oval(gold, 0, 0.332, 0, 0.044)
  item('drop')
  oval(sky, 0, 0, 0, 0.022, 0.051, 0.021, -0.18)
  kit = all.Dash
  item('rocket')
  for (const i of sides) oval(coral, 0.121 * i, -0.126, 0, 0.058, 0.124, 0.065, i * 0.49)
  oval(white, 0, 0, 0, 0.137, 0.286, 0.126)
  cup(red, 0, 0.219, 0, 0.008, 0.118, 0.194)
  ring(navy, 0, 0.033, 0.114, 0.074, 0.018)
  oval(sky, 0, 0.033, 0.117, 0.069, 0.069, 0.024)
  cup(ink, 0, -0.245, 0, 0.079, 0.109, 0.091)
  item('fire')
  oval(coral, 0, -0.111, 0, 0.082, 0.191, 0.062)
  oval(lemon, 0, -0.059, 0.049, 0.041, 0.119, 0.028)
  item('chest')
  block(wood, 0, 0, 0, 0.661, 0.319, 0.31)
  for (const i of sides) block(gold, i * 0.249, 0, 0, 0.073, 0.331, 0.333)
  block(gold, 0, 0.121, 0, 0.68, 0.049, 0.351)
  block(lemon, 0, 0.064, 0.164, 0.131, 0.144, 0.048)
  oval(ink, 0, 0.07, 0.191, 0.029, 0.039, 0.022)
  item('lid')
  block(wood, 0, 0, 0, 0.675, 0.171, 0.325)
  for (const i of sides) block(gold, i * 0.249, 0, 0, 0.073, 0.179, 0.331)
  item('coin')
  oval(gold, 0, 0, 0, 0.103, 0.103, 0.024)
  ring(lemon, 0, 0, 0.018, 0.086, 0.009)
  star(lemon, 0, 0, 0.032, 0.055)
  item('bat')
  block(wood, 0, 0.087, 0, 0.046, 0.39, 0.048)
  block(mint, 0, 0.039, 0, 0.056, 0.237, 0.056)
  block(0xffb54b, 0, 0.429, 0, 0.149, 0.481, 0.07)
  block(blue, 0, 0.34, 0.036, 0.127, 0.176, 0.017)
  star(lemon, 0, 0.351, 0.054, 0.051)
  item('ball')
  oval(red, 0, 0, 0, 0.089)
  ring(white, 0, 0, 0, 0.089, 0.008, 1.57, 0.59)
  item('booster')
  cup(navy, 0, 0, 0, 0.11, 0.11, 0.427)
  oval(coral, 0, 0.193, 0, 0.11, 0.151, 0.106)
  cup(sky, 0, -0.189, 0, 0.12, 0.14, 0.087)
  block(gold, 0, 0.028, 0.107, 0.125, 0.051, 0.025)
  item('car')
  block(coral, 0, 0, 0, 1.396, 0.327, 0.323)
  block(gold, 0, -0.089, 0.177, 1.39, 0.054, 0.042)
  block(navy, -0.607, 0.189, 0, 0.056, 0.198, 0.054, 0.19)
  block(red, -0.616, 0.276, 0, 0.244, 0.062, 0.139)
  oval(lemon, 0.647, 0.053, 0.147, 0.1, 0.058, 0.042)
  star(lemon, 0, 0.016, 0.175, 0.124)
  item('wheel')
  wheel(0, 0, 0, 0.187)
  for (const i of sides) block(white, i * 0.076, 0, 0.067, 0.06, 0.027, 0.02)
  item('flag')
  block(navy, 0, 0, 0, 0.029, 0.754, 0.03)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++)
      block((i + j) % 2 ? white : ink, 0.046 + i * 0.089, 0.328 - j * 0.089, 0, 0.091, 0.091, 0.016)
  return all
}
