// Standalone 600 x 600 Lottie scenes. Positions are in artwork coordinates,
// with 30 frames per second. The source characters keep their original rigs.
const still = (k) => ({ a: 0, k })
const track = (points) => ({
  a: 1,
  k: points.map(([t, value], i) => {
    const s = Array.isArray(value) ? value : [value]
    return i === points.length - 1 ? { t, s } : { t, s, i: { x: [0.55], y: [1] }, o: { x: [0.32], y: [0] } }
  }),
})
const rgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1)
const ink = '#251747'
function vector(points, fill, weight = 5, stroke = ink) {
  const zeros = points.map(() => [0, 0])
  const shape = { ty: 'sh', ks: still({ v: points, i: zeros, o: points.map(() => [0, 0]), c: !!fill }) }
  const color = { ty: 'fl', o: still(100), c: still(rgba(fill || ink)), r: 1 }
  const line = { ty: 'st', o: still(100), c: still(rgba(stroke)), w: still(weight), lc: 2, lj: 2 }
  return {
    ty: 'gr',
    it: [
      shape,
      ...(fill ? [color] : []),
      ...(weight ? [line] : []),
      { ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) },
    ],
  }
}

function prop(data, name, shapes, path, rotation, scale, behind = false) {
  const layer = {
    ty: 4,
    ddd: 0,
    ind: data.layers.length + 1,
    nm: name,
    ip: 0,
    op: data.op,
    st: 0,
    sr: 1,
    bm: 0,
    ks: {
      a: still([0, 0, 0]),
      p: track(path.map(([t, x, y]) => [t, [x, y, 0]])),
      r: track(rotation),
      s: track(scale.map(([t, s]) => [t, [s, s, 100]])),
      o: still(100),
    },
    shapes,
  }
  if (behind) data.layers.push(layer)
  else data.layers.unshift(layer)
}

function sparkles(data, points) {
  for (const [i, [x, y]] of points.entries()) {
    const start = 7 + i * 16
    prop(
      data,
      'Star ' + (i + 1),
      [
        vector(
          [
            [0, -23],
            [6, -6],
            [19, 0],
            [6, 6],
            [0, 23],
            [-6, 6],
            [-19, 0],
            [-6, -6],
          ],
          i % 2 ? '#a283ff' : '#ffd852',
          3,
        ),
      ],
      [
        [0, x, y],
        [start, x, y],
        [start + 32, x + 3, y - 28],
      ],
      [
        [start, -30],
        [start + 32, 34],
      ],
      [
        [0, 0],
        [start, 0],
        [start + 12, 81],
        [start + 32, 0],
        [120, 0],
      ],
    )
  }
}

function delivery(data) {
  // Sealed mail spins out of the slipstream, with a second, smaller letter.
  for (let i = 0; i < 2; i++) {
    const t = 5 + i * 53
    prop(
      data,
      'Loft post',
      [
        vector(
          [
            [-31, -14],
            [0, 7],
            [31, -14],
          ],
          null,
          4,
        ),
        vector(
          [
            [-7, 5],
            [0, -2],
            [7, 5],
            [0, 12],
          ],
          '#ffd54d',
          3,
        ),
        vector(
          [
            [-35, -19],
            [35, -19],
            [35, 23],
            [-35, 23],
          ],
          '#fff9ef',
        ),
      ],
      [
        [0, 165, 242],
        [t, 165, 242],
        [t + 15, 102, 174],
        [t + 36, 86, 116],
        [t + 49, 41, 82],
      ],
      [
        [t, 15],
        [t + 17, -17],
        [t + 36, 12],
        [t + 49, -23],
      ],
      [
        [0, 0],
        [t, 0],
        [t + 18, 100],
        [t + 32, 85],
        [t + 49, 0],
        [120, 0],
      ],
      true,
    )
  }
  sparkles(data, [
    [484, 150],
    [543, 252],
    [145, 125],
    [470, 104],
    [539, 204],
  ])
}

function paperPlane(data) {
  const shape = [
    vector(
      [
        [-6, 3],
        [-21, 32],
        [42, -26],
      ],
      '#baadff',
      4,
    ),
    vector(
      [
        [-46, -2],
        [42, -26],
        [-6, 3],
        [-21, 32],
        [-20, 9],
      ],
      '#fff6d0',
      4,
    ),
    vector(
      [
        [-6, 3],
        [42, -26],
        [8, 31],
      ],
      '#fffefb',
      4,
    ),
  ]
  prop(
    data,
    'A story takes flight',
    shape,
    [
      [0, 213, 418],
      [14, 140, 385],
      [29, 73, 276],
      [46, 97, 125],
      [62, 214, 69],
      [77, 382, 59],
      [94, 517, 153],
      [112, 548, 315],
      [120, 556, 343],
    ],
    [
      [0, -80],
      [36, -34],
      [64, 19],
      [81, 50],
      [105, 95],
      [120, 130],
    ],
    [
      [0, 0],
      [16, 0],
      [27, 77],
      [50, 104],
      [82, 89],
      [107, 57],
      [120, 0],
    ],
    true,
  )
  sparkles(data, [
    [83, 343],
    [81, 210],
    [139, 117],
    [271, 80],
    [442, 130],
    [514, 242],
  ])
}

function equalizer(data) {
  for (let i = 0; i < 11; i++) {
    const x = 181 + i * 24
    const keys = Array.from({ length: 17 }, (_, f) => [
      7.5 * f,
      [100, 19 + Math.floor(76 * Math.abs(Math.sin((f * Math.PI) / 4 + i * 0.76))), 100],
    ])
    prop(
      data,
      'Music pulse ' + (i + 1),
      [
        vector(
          [
            [0, -18],
            [0, 18],
          ],
          null,
          13,
          i % 3 === 0 ? '#f4629b' : i % 3 === 1 ? '#6a47e7' : '#ec9921',
        ),
      ],
      [
        [0, x, 552],
        [120, x, 552],
      ],
      [
        [0, 0],
        [120, 0],
      ],
      [
        [0, 100],
        [120, 100],
      ],
    )
    data.layers[0].ks.s = track(keys)
  }
  sparkles(data, [
    [110, 236],
    [494, 334],
    [328, 70],
    [94, 387],
    [431, 82],
  ])
}

// Inky sends one heart from each side of the hug, with a delayed glint.
function hearts(data) {
  for (const [index, side] of [-1, 1].entries()) {
    const start = 8 + index * 49
    prop(
      data,
      'Heart trail',
      [
        vector(
          [
            [-18, -10],
            [-16, -15],
            [-11, -17],
          ],
          null,
          4,
          '#fff6e7',
        ),
        vector(
          [
            [0, 25],
            [-22, 4],
            [-26, -7],
            [-24, -17],
            [-16, -23],
            [-7, -22],
            [0, -16],
            [7, -22],
            [16, -23],
            [24, -17],
            [26, -7],
            [22, 4],
          ],
          index ? '#ffa1c6' : '#ff668b',
          4,
        ),
      ],
      [
        [0, 300 + side * 73, 317],
        [start, 300 + side * 73, 317],
        [start + 18, 300 + side * 182, 219],
        [start + 43, 300 + side * 203, 99],
      ],
      [
        [0, -25 * side],
        [start + 22, 16 * side],
        [start + 43, -9 * side],
      ],
      [
        [0, 0],
        [start, 0],
        [start + 15, 114],
        [start + 26, 82],
        [start + 43, 0],
      ],
      true,
    )
  }
  sparkles(data, [
    [81, 172],
    [146, 129],
    [512, 225],
    [456, 117],
  ])
}

// A folded paper plane banks as it emerges from Folio's book.
function pages(data) {
  prop(
    data,
    'Paper plane',
    [
      vector(
        [
          [-13, 0],
          [-8, 26],
          [3, 10],
        ],
        '#8456dd',
        4,
      ),
      vector(
        [
          [-46, -23],
          [46, -12],
          [-13, 2],
          [-8, 26],
        ],
        '#fee48c',
        4,
      ),
      vector(
        [
          [-13, 2],
          [46, -12],
          [-26, 23],
        ],
        '#fffaf1',
        4,
      ),
      vector(
        [
          [-26, 23],
          [46, -12],
          [-6, 28],
        ],
        '#ffb45c',
        4,
      ),
    ],
    [
      [0, 285, 363],
      [10, 285, 363],
      [29, 113, 283],
      [50, 134, 117],
      [77, 372, 68],
      [94, 495, 130],
      [111, 527, 270],
    ],
    [
      [0, -145],
      [29, -88],
      [50, -26],
      [77, 16],
      [94, 58],
      [111, 96],
    ],
    [
      [0, 0],
      [10, 0],
      [29, 94],
      [51, 75],
      [78, 105],
      [94, 78],
      [111, 0],
    ],
    true,
  )
  sparkles(data, [
    [108, 378],
    [71, 237],
    [178, 111],
    [406, 91],
    [520, 185],
  ])
}

function quiz(data) {
  for (const side of [-1, 1]) {
    const t = side === 1 ? 18 : 64
    for (let k = 0; k < 3; k++) {
      const r = side * (k - 1) * 29
      const x = 300 + side * 173,
        y = 188 + k * 40
      prop(
        data,
        'Aha rays',
        [
          vector(
            [
              [-19, -3],
              [18, -6],
              [16, 6],
              [-20, 3],
            ],
            k === 1 ? '#ff9156' : '#ffe056',
            3,
          ),
        ],
        [
          [0, x, y],
          [t, x, y],
          [t + 14, x + side * 44, y + (k - 1) * 7],
          [t + 32, x + side * 73, y + (k - 1) * 28],
        ],
        [
          [0, r],
          [t + 32, r],
        ],
        [
          [0, 0],
          [t, 0],
          [t + 13, 108],
          [t + 32, 0],
        ],
        true,
      )
    }
  }
}

// Stagger the speed lines as Zippy races the clock.
function sprint(data) {
  for (let i = 0; i < 8; i++) {
    const t = i * 12 + 1
    const y = 180 + (i % 4) * 63
    prop(
      data,
      'Dash ' + i,
      [
        vector(
          [
            [-37, 0],
            [37, 0],
          ],
          null,
          12,
          i % 2 ? '#2fd6c2' : '#fff9ce',
        ),
      ],
      [
        [0, 537, y],
        [t, 537, y],
        [t + 13, 314, y],
        [t + 31, 65, y],
      ],
      [
        [0, -6],
        [t + 31, -6],
      ],
      [
        [0, 0],
        [t, 0],
        [t + 6, 96],
        [t + 24, 102],
        [t + 31, 0],
      ],
      true,
    )
  }
  sparkles(data, [
    [134, 378],
    [505, 139],
    [110, 152],
    [503, 309],
  ])
}

const art = {
  hearts,
  pages,
  quiz,
  sprint,
  graduate: (data) =>
    sparkles(data, [
      [98, 250],
      [390, 126],
      [510, 242],
      [82, 415],
    ]),
  delivery,
  story: paperPlane,
  music: equalizer,
  mystery: (data) =>
    sparkles(data, [
      [493, 186],
      [520, 281],
      [101, 208],
      [488, 381],
      [147, 125],
    ]),
  idea: (data) =>
    sparkles(data, [
      [485, 89],
      [551, 161],
      [476, 248],
      [81, 231],
      [137, 120],
    ]),
  approved: (data) =>
    sparkles(data, [
      [86, 151],
      [447, 102],
      [538, 281],
      [126, 349],
    ]),
  trophy: (data) =>
    sparkles(data, [
      [98, 215],
      [427, 118],
      [492, 277],
      [135, 416],
    ]),
}

export function illustrate(scene, data) {
  data.nm = 'Nibloft • ' + scene
  art[scene](data)
  return data
}
