import { sculpt, type Point } from './sculpt.ts'
const cream = 0xfff1ca,
  white = 0xfffcff,
  navy = 0x241846,
  coral = 0xff527a,
  gold = 0xffc731,
  teal = 0x26e4c6
const bolt = [
  [0.04, 0.25],
  [-0.16, -0.03],
  [-0.03, -0.03],
  [-0.08, -0.24],
  [0.16, 0.045],
  [0.025, 0.045],
]
export function companion(who: number) {
  const { part, ball, cord, badge, star, batches, body, surface, decal } = sculpt()
  const zippy = who === 0,
    inky = who === 2 || who === 3 || who === 4
  const skin = [0xffcf36, 0x41e8ce, 0xa58aff, 0xff99ad, 0x3979f6][who]
  let depth: (x: number, y: number) => number
  if (zippy) {
    depth = body(
      skin,
      [
        [0, -0.84, 0.01],
        [0, -0.68, 0.58],
        [0, -0.44, 0.86],
        [0, -0.18, 1.04],
        [0, 0.17, 0.92],
        [0, 0.56, 0.84],
        [0.04, 0.86, 0.724],
        [0.177, 1.076, 0.615],
        [0.4, 1.21, 0.43],
        [0.636, 1.247, 0.225],
        [0.84, 1.215, 0.006],
      ],
      0.78,
    )
    for (const d of [-1, 1]) {
      surface(
        0xffc32b,
        40,
        24,
        (u, v) => {
          const a = -u * Math.PI * 2,
            r = (1 - v ** 1.7) * 0.392
          return [d * (0.677 + v * 0.543), -0.048 - v * 0.138 + Math.sin(a) * r * 0.808, Math.cos(a) * r * d]
        },
        true,
      )
    }
    surface(
      0xffc322,
      40,
      20,
      (u, v) => {
        const a = -u * Math.PI * 2,
          r = 0.32 * (1 - v * v)
        return [0.418 + v * 0.678, 0.58 + v * 0.287 + Math.sin(a) * r * 0.68, Math.cos(a) * r]
      },
      true,
    )
    ball(gold, [0, -0.62, 0], [0.56, 0.5, 0.46])
    for (const d of [-1, 1]) {
      ball(0x522770, [d * 0.42, -1.13, 0.08], [0.341, 0.177, 0.43], -0.12 * d)
      ball(0xad5bcd, [d * 0.43, -1.04, 0.106], [0.333, 0.18, 0.412])
    }
    // Scarf with a knot and two independent ribbon ends.
    ball(0x078e9a, [0, -0.77, 0], [0.77, 0.15, 0.64], -0.05)
    ball(teal, [0, -0.66, 0], [0.8, 0.154, 0.7], -0.05)
    ball(0x15bead, [-0.44, -0.61, -0.47], [0.23, 0.2, 0.22])
    badge(
      teal,
      [-0.46, -0.57, -0.51],
      [
        [0.06, 0.04],
        [-0.41, 0.08],
        [-0.87, -0.03],
        [-0.64, -0.13],
        [-0.73, -0.32],
        [-0.29, -0.2],
        [0.06, -0.17],
      ],
      0.07,
      0.04,
      0.2,
    )
    ball(0x0a878a, [0, -0.69, 0.705], [0.175, 0.175, 0.06])
    badge(
      gold,
      [0, -0.68, 0.77],
      bolt.map(([x, y]) => [x * 0.49, y * 0.49]),
      0.02,
      0.014,
    )
    badge(0xff8d1a, [0, 0.16, -0.758], bolt, 0.04, 0.023)
    part('accent')
    badge(gold, [1.307, 0.609, 0.075], bolt, 0.06, 0.025, -0.1)
    star(cream, [1.428, 0.91, 0.02], 0.095)
    part('body')
  } else if (!inky) {
    depth = body(
      skin,
      [
        [0, -1.21, 0.01],
        [0, -1.13, 0.57],
        [0, -0.87, 0.88],
        [0, -0.35, 0.99],
        [0, 0.13, 0.95],
        [0, 0.52, 0.82],
        [0, 0.8, 0.62],
        [0, 0.97, 0.25],
        [0, 0.99, 0.01],
      ],
      0.78,
    )
    for (const d of [-1, 1]) {
      ball(0x0facae, [d * 0.47, -1.12, 0], [0.37, 0.18, 0.39])
      ball(skin, [d * 0.47, -1.07, 0], [0.36, 0.17, 0.38])
    }
    // Continuous curved leaves with a rolled binding.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const cover = i === 0
        const width = 1.19 - 0.038 * i
        const top = (u: number, v: number): Point => [
          d * width * u,
          0.733 + i * 0.067 + 0.275 * Math.sin(u * Math.PI) - 0.036 * u - 0.058 * v * v,
          0.43 * v,
        ]
        const paper = [0x037e7f, 0xffb752, 0xffd990, 0xfff6d6][i]
        surface(paper, 30, 12, (u, v) => top(u, (v * 2 - 1) * -d))
        surface(paper, 30, 12, (u, v) => {
          const [x, y, z] = top(u, (v * 2 - 1) * d)
          return [x, y - 0.07, z]
        })
        for (const side of [-1, 1]) {
          const path = Array.from({ length: 12 }, (_, j): Point => {
            const [x, y, z] = top(j / 11, side)
            return [x, y - 0.036, z]
          })
          cord(paper, cover ? 0.062 : 0.039, ...path)
        }
        const [x, y] = top(1, 0)
        cord(paper, cover ? 0.06 : 0.039, [x, y - 0.1, -0.43], [x, y - 0.036, 0], [x, y - 0.1, 0.43])
      }
    }
    badge(
      coral,
      [0, 1.06, -0.03],
      [
        [0, -0.09],
        [-0.04, 0.13],
        [0.15, 0.43],
        [0.15, 0.27],
        [0.32, 0.34],
        [0.11, 0.08],
      ],
      0.075,
      0.021,
    )
    part('book')
    for (const d of [-1, 1]) {
      // Front book, with tapered pages and raised ink strokes.
      badge(
        0xe93868,
        [0, -0.68, 0.74],
        [
          [0, 0.16],
          [0.38 * d, 0.32],
          [0.85 * d, 0.34],
          [0.78 * d, -0.29],
          [0.4 * d, -0.34],
          [0, -0.49],
        ],
        0.1,
        0.044,
      )
      const page = (u: number, v: number): Point => [
        d * u * (0.829 - 0.064 * v),
        -0.47 + 0.176 * (2 * u - u * u) - 0.56 * v,
        0.914 + 0.061 * Math.sin(Math.PI * u) - u * 0.04,
      ]
      // Fill the edges between the raised paper and its cover.
      for (const edge of [0, 1]) {
        surface(0xffcf92, 28, 5, (u, v) => {
          const [x, y, z] = page(edge === 0 ? u : 1 - u, edge)
          return [x, y, z - (d === 1 ? v : 1 - v) * 0.158]
        })
        surface(0xf8cf8a, 10, 4, (u, v) => {
          const [x, y, z] = page(edge, edge === 1 ? u : 1 - u)
          return [x, y, z - (d === 1 ? v : 1 - v) * 0.11]
        })
      }
      surface(cream, 32, 18, (u, v) => page(u, d > 0 ? 1 - v : v))
      for (const v of [0, 1]) cord(cream, 0.024, ...Array.from({ length: 10 }, (_, i) => page(i / 9, v)))
      for (const u of [0, 1]) cord(cream, 0.024, page(u, 0), page(u, 0.5), page(u, 1))
      for (let i = 0; i < 3; i++)
        cord(
          0xde9c5a,
          0.014,
          ...Array.from({ length: 9 }, (_, j): Point => {
            const [x, y, z] = page(0.17 + j * (i === 2 ? 0.051 : 0.073), 0.239 + i * 0.229)
            return [x, y, z + 0.011]
          }),
        )
    }
    cord(0xc6764c, 0.018, [0, -0.48, 0.945], [0, -1.034, 0.945])
    badge(
      0x00b29f,
      [0.49, -0.88, 0.973],
      [
        [-0.07, 0.03],
        [0.07, 0.03],
        [0.07, -0.27],
        [0, -0.19],
        [-0.07, -0.27],
      ],
      0.014,
      0.014,
    )
    part('body')
    ball(0x078d98, [0, -0.25, -0.63], [0.61, 0.66, 0.25])
    ball(0x13beae, [0, -0.12, -0.77], [0.57, 0.39, 0.17])
    star(gold, [0, -0.27, -0.96], 0.14)
  } else if (who === 3) {
    // Lumi is a coral axolotl. The outer fronds and little fins
    // form a wide silhouette, with a pearl and star on her forehead.
    depth = body(
      skin,
      [
        [0, -1.06, 0.02],
        [0, -0.92, 0.52],
        [0, -0.62, 0.71],
        [0, -0.42, 0.9],
        [0, -0.1, 1.025],
        [0, 0.32, 0.98],
        [0, 0.65, 0.76],
        [0, 0.88, 0.44],
        [0, 0.95, 0.01],
      ],
      0.79,
    )
    for (const d of [-1, 1]) {
      for (const [x, y, r, angle] of [
        [0.77, 0.82, 0.46, 0.49],
        [1.025, 0.49, 0.42, 1.04],
        [1.06, 0.135, 0.34, 1.74],
      ]) {
        ball(0xfc537b, [d * x, y, -0.07], [0.175, r, 0.155], -angle * d)
        ball(0xff929e, [d * x, y, 0.049], [0.099, r * 0.77, 0.072], -angle * d)
      }
      ball(0xf76088, [d * 0.34, -1.01, 0.04], [0.31, 0.17, 0.36], 0.16 * d)
      ball(0xffb2ba, [d * 0.34, -0.98, 0.07], [0.29, 0.146, 0.36], 0.16 * d)
    }
    decal(depth, 0xffeddb, [0, 0.024, 0.009], 0.819, 0.58, 0.013)
    const outer = depth
    depth = (x, y) => outer(x, y) + 0.009 + 0.013 * (1 - (x / 0.819) ** 2 - ((y - 0.024) / 0.58) ** 2)
    ball(0x36c8bb, [0, -0.61, 0], [0.777, 0.083, 0.597])
    ball(0xf68c39, [0, -0.67, 0.59], [0.167, 0.169, 0.066])
    star(0xffec80, [0, -0.666, 0.665], 0.125)
    cord(0xff688e, 0.1, [0, -0.88, -0.23], [0.32, -0.97, -0.78], [0.72, -0.72, -0.95], [0.82, -0.45, -0.96])
    ball(0xff91ae, [0.82, -0.42, -0.94], [0.196, 0.3, 0.09], -0.5)
    // Shape the jewel against the same curved surface as the head. Its
    // vertices stay in the body mesh through breathing, waving and spins.
    const jewel = (color: number, size: number, offset: number, bulge: number) => {
      surface(
        color,
        64,
        15,
        (u, v) => {
          const theta = u * Math.PI * 2
          const scale = size * (1 - v * 0.9999)
          const x = scale * Math.cos(theta) * (0.4 + 0.6 * Math.abs(Math.cos(theta)) ** 5)
          const y = 0.705 + scale * 0.84 * Math.sin(theta) * (0.4 + 0.6 * Math.abs(Math.sin(theta)) ** 5)
          return [x, y, outer(x, y) + offset + bulge * (1 - (1 - v) ** 2)]
        },
        true,
      )
    }
    jewel(0xde7133, 0.18, 0.012, 0.021)
    jewel(0xffc02a, 0.157, 0.038, 0.035)
    jewel(0xffef98, 0.106, 0.077, 0.017)
    for (const d of [-1, 1])
      ball(0xffeabb, [d * 0.235, 0.697, outer(d * 0.235, 0.697) + 0.02], [0.046, 0.046, 0.045])
  } else if (who === 4) {
    // Dash, a sky-racing dragon. Swept horns, folded wings, a flight
    // jacket and a pair of brass-rimmed goggles keep him readable in profile.
    const orange = 0xff7b25,
      blue = 0x2156bc
    depth = body(
      skin,
      [
        [0, -1.07, 0.02],
        [0, -0.97, 0.45],
        [0, -0.79, 0.6],
        [0, -0.55, 0.66],
        [0, -0.38, 0.88],
        [0, -0.12, 1.01],
        [0, 0.31, 0.979],
        [0, 0.64, 0.795],
        [0, 0.85, 0.49],
        [0, 0.93, 0.01],
      ],
      0.82,
    )
    const outer = depth
    for (const d of [-1, 1]) {
      // Curved, tapered amber horns.
      surface(
        orange,
        36,
        25,
        (u, v) => {
          const a = 2 * Math.PI * u,
            r = 0.196 * (1 - v ** 1.5) + 0.002
          return [
            d * (0.59 + 0.24 * v + 0.07 * Math.sin(Math.PI * v)) + Math.sin(a) * r,
            0.52 + 0.75 * v,
            -0.06 - 0.27 * v * v + Math.cos(a) * r,
          ]
        },
        true,
      )
      ball(0xffc14d, [d * 0.685, 0.723, -0.077], [0.196, 0.059, 0.191], -0.32 * d)
      ball(blue, [d * 0.922, 0.352, -0.14], [0.175, 0.366, 0.196], -0.99 * d)
      ball(0x63c5ff, [d * 0.986, 0.393, 0.016], [0.08, 0.22, 0.056], -0.99 * d)
      const wing = [
        [0.44, -0.65],
        [0.68, -0.17],
        [1.248, 0.118],
        [1.143, -0.32],
        [1.244, -0.55],
        [0.985, -0.53],
        [0.96, -0.796],
        [0.64, -0.63],
      ]
      badge(
        blue,
        [0, 0, -0.42],
        wing.map(([x, y]) => [x * d, y]),
        0.113,
        0.038,
      )
      badge(
        0x4bcafa,
        [0, 0, -0.347],
        wing.map(([x, y]) => [(0.84 + (x - 0.84) * 0.72) * d, -0.36 + (y + 0.36) * 0.7]),
        0.017,
        0.015,
      )
      ball(0x182f67, [d * 0.344, -1.043, 0.084], [0.339, 0.193, 0.408], d * 0.13)
      ball(orange, [d * 0.344, -1.006, 0.125], [0.33, 0.159, 0.405], d * 0.13)
      ball(0xffe1a5, [d * 0.344, -1.027, 0.47], [0.155, 0.052, 0.049])
    }
    cord(blue, 0.14, [0, -0.88, -0.22], [0.29, -1, -0.794], [0.68, -0.94, -1.02], [0.93, -0.72, -0.98])
    badge(
      orange,
      [0.973, -0.71, -1.02],
      [
        [-0.16, -0.04],
        [0.092, 0.225],
        [0.146, -0.066],
        [0.018, -0.127],
      ],
      0.11,
      0.024,
    )
    for (let i = 0; i < 4; i++)
      ball(0x51c1fa, [0, 0.926 - i * 0.245, -0.154 - i * 0.197], [0.128, 0.17, 0.17])
    decal(depth, 0xc6eaff, [0, -0.008, 0.012], 0.789, 0.514, 0.02)
    depth = (x, y) => outer(x, y) + 0.012 + 0.02 * (1 - (x / 0.789) ** 2 - ((y + 0.008) / 0.514) ** 2)
    ball(0x163a83, [0, -0.607, 0], [0.754, 0.164, 0.622])
    ball(0xff8127, [0, -0.563, 0.016], [0.79, 0.109, 0.662], -0.035)
    badge(
      0xffde71,
      [0, -0.606, 0.708],
      bolt.map(([x, y]) => [x * 0.53, y * 0.53]),
      0.046,
      0.017,
    )
    cord(0x173567, 0.069, [-0.26, 0.71, 0.64], [0, 0.696, 0.67], [0.26, 0.71, 0.64])
    for (const d of [-1, 1]) {
      const x = d * 0.345
      ball(0x1c3467, [x, 0.726, 0.508], [0.322, 0.235, 0.168], -0.164 * d)
      ball(0xffb730, [x, 0.729, 0.602], [0.292, 0.207, 0.123], -0.164 * d)
      ball(0x134d8a, [x, 0.731, 0.668], [0.244, 0.164, 0.091], -0.164 * d)
      ball(0x26ddfc, [x, 0.75, 0.717], [0.198, 0.119, 0.058], -0.164 * d)
      ball(0xb5faff, [x - 0.075, 0.766, 0.767], [0.041, 0.084, 0.02], -0.48)
    }
  } else {
    const hood = body(
      0x9774ff,
      [
        [0.05, -0.82, 0.01],
        [0, -0.74, 0.51],
        [0, -0.47, 0.86],
        [0, -0.05, 1.005],
        [0.012, 0.33, 0.924],
        [0.048, 0.65, 0.71],
        [0.018, 0.98, 0.54],
        [-0.15, 1.23, 0.42],
        [-0.4, 1.36, 0.25],
        [-0.61, 1.394, 0.01],
      ],
      0.8,
    )
    surface(
      0x8252ea,
      24,
      60,
      (u, v) => {
        const t = v * Math.PI * 1.68
        const angle = -u * 2 * Math.PI
        const r = 0.156 * (1 - v ** 2.75)
        return [
          0.369 * Math.sin(t) + Math.cos(angle) * r,
          -0.709 - 0.69 * v,
          0.197 * Math.cos(t) + Math.sin(angle) * r,
        ]
      },
      true,
    )
    ball(0x6940be, [0.055, -0.698, 0], [0.49, 0.177, 0.48])
    decal(hood, 0x7240dd, [0, 0.019, 0.009], 0.885, 0.644, 0.055)
    const frame = (x: number, y: number) =>
      hood(x, y) + 0.009 + 0.055 * (1 - (x / 0.885) ** 2 - ((y - 0.019) / 0.644) ** 2)
    decal(frame, 0x26154d, [0, 0.026, 0.006], 0.834, 0.596, 0.02)
    depth = (x, y) => frame(x, y) + 0.006 + 0.02 * (1 - (x / 0.834) ** 2 - ((y - 0.026) / 0.596) ** 2)
    star(0xffdc67, [0, -0.655, 0.583], 0.115)
    ball(0x432187, [0, 0.09, -0.687], [0.65, 0.54, 0.15])
    for (const [x, y, r] of [
      [-0.3, 0.13, 0.08],
      [0.2, 0.27, 0.12],
      [0.05, -0.12, 0.065],
    ])
      star(0xffdf7a, [x, y, -0.82], r)
    star(cream, [-0.25, 1.035, 0.383], 0.11)
    star(0xded1ff, [0.58, 0.68, 0.404], 0.065)
    ball(0xbda1ff, [-0.83, 0.37, 0.26], [0.07, 0.15, 0.07], -0.53)
    part('accent')
    star(gold, [1.06, 0.94, 0.34], 0.18)
    ball(0xffdc8e, [1.25, 0.65, 0.29], [0.055, 0.055, 0.055])
    part('body')
  }

  for (const d of [-1, 1]) {
    const arm = zippy ? 0.69 : 0.81
    part(d === 1 ? 'hand' : 'left')
    const y = inky ? -0.256 : zippy ? -0.422 : -0.61
    const x = inky ? 1.052 : zippy ? 1.019 : 0.83
    const z = inky ? 0.46 : zippy ? 0.578 : 0.94
    cord(
      who === 4 ? 0x275cc8 : who === 3 ? 0xff7997 : inky ? 0x7046d2 : skin,
      0.114,
      [arm * d, y - 0.01, 0.09],
      [(x + 0.065) * d, y - 0.06, z * 0.62],
      [x * d, y, z],
    )
    ball(skin, [x * d, y, z], [0.202, 0.194, 0.166], d * 0.25)
    ball(skin, [(x - 0.116) * d, y + 0.062, z + 0.074], [0.087, 0.106, 0.092], 0.36 * d)
    part('body')
    const cx = (zippy ? 0.54 : inky ? 0.585 : 0.626) * d,
      cy = zippy ? -0.126 : -0.135
    decal(depth, inky ? 0xff86bd : 0xff7588, [cx, cy, 0.01], 0.116, 0.051, 0.012, d * 0.09)
    if (!inky)
      for (const dx of [-0.04, 0.026])
        decal(depth, 0xffbba1, [cx + dx, cy + 0.008, 0.025], 0.012, 0.022, 0.003, -0.1)
  }
  for (const d of zippy ? [0] : [-1, 1]) {
    const x = (inky ? 0.321 : 0.343) * d,
      y = zippy ? 0.27 : inky ? 0.12 : 0.155,
      s = zippy ? 1.38 : inky ? 0.937 : 1
    part('eyes')
    const iris = x * 0.94
    decal(
      depth,
      who === 4 ? 0x173568 : who === 3 ? 0x782d56 : inky ? 0xffc548 : navy,
      [x, y, 0.009],
      0.265 * s,
      0.316 * s,
      0.018,
    )
    decal(
      depth,
      who === 4 ? white : inky ? 0xffed9b : white,
      [x, y - 0.004, 0.029],
      0.241 * s,
      0.288 * s,
      0.023,
    )
    part('pupils')
    decal(
      depth,
      who === 4 ? 0x2f96f9 : inky ? 0xc656ba : 0x7660dc,
      [iris, y - 0.014, 0.054],
      0.188 * s,
      0.233 * s,
      0.016,
    )
    decal(depth, 0x241747, [iris, y + 0.002, 0.072], 0.179 * s, 0.21 * s, 0.031)
    decal(depth, 0x140c35, [iris, y + 0.023, 0.084], 0.159 * s, 0.175 * s, 0.023)
    decal(depth, white, [iris - 0.072 * s, y + 0.1 * s, 0.109], 0.063 * s, 0.069 * s, 0.01)
    decal(depth, 0xf1caff, [iris - 0.063 * s, y - 0.123 * s, 0.106], 0.023 * s, 0.025 * s, 0.007)
    star(white, [iris + 0.072 * s, y - 0.047 * s, depth(iris + 0.072 * s, y - 0.047 * s) + 0.113], 0.055 * s)
    part('brows')
    if (inky) {
      const brow = [-0.123, -0.06, 0, 0.06, 0.123].map((dx): Point => {
        const yy = 0.433 - 2.55 * dx * dx - dx * d * 0.1
        return [x + dx, yy, depth(x + dx, yy) + 0.022]
      })
      cord(who === 4 ? 0x172754 : who === 3 ? 0xb04466 : 0xb8a0ff, 0.022, ...brow)
    } else {
      const xb = zippy ? -0.137 : x
      const brow = [-0.16, -0.08, 0, 0.08, 0.16].map((dx): Point => {
        const yy = y + 0.435 * s - 2.3 * dx * dx + dx * (zippy ? 0.16 : -0.1 * d)
        return [xb + dx, yy, depth(xb + dx, yy) + 0.014]
      })
      cord(navy, 0.031, ...brow)
    }
  }
  // Both lip surfaces share the same resting curve. The renderer can bend
  // the corners independently from opening the jaw and rounding the lips.
  const y = zippy ? -0.29 : inky ? -0.248 : -0.208
  const half = zippy ? 0.24 : inky ? 0.19 : 0.176
  for (const tongue of [false, true]) {
    part(tongue ? 'tongue' : 'mouth')
    surface(tongue ? 0xff7191 : inky ? 0x110928 : navy, 40, 10, (u, v) => {
      const a = (2 * u - 1) * (tongue ? 0.69 : 1)
      const radius = Math.sqrt(Math.max(0, 1 - a * a))
      const h = tongue ? -0.58 + 0.26 * (2 * v - 1) * Math.sin(u * Math.PI) : 2 * v - 1
      const x = a * half
      const yy = y + 0.054 * a * a + 0.067 * radius * h
      return [x, yy, depth(x, yy) + (tongue ? 0.06 : 0.044)]
    })
  }
  return batches
}
