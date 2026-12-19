import { reactionLines } from '../data/reactionLines.ts'
import type { PropFrame } from './stage'

// Order is local to a companion. Keep each line with its choreography.
export const shows = [
  [
    ['skate', 'Kickflip!', 'किकफ़्लिप!'],
    ['snap', 'Say cheese!', 'मुस्कुराओ!'],
    ['archery', 'Bullseye!', 'सीधा निशाने पर!'],
    ['basket', 'Nothing but net!', 'क्या बास्केट है!'],
    ['win', 'We did it!', 'हम जीत गए!'],
  ],
  [
    ['stack', 'My weekend reading.', 'इस हफ़्ते ये पढ़ूँगा।'],
    ['clue', 'Aha! Paw prints!', 'अरे! पंजों के निशान!'],
    ['experiment', 'One more drop…', 'बस एक और बूँद…'],
    ['planes', 'Air mail for you!', 'तुम्हारी चिट्ठी आई!'],
    ['piano', 'Name that tune!', 'धुन पहचानो!'],
  ],
  [
    ['orbit', 'Saturn says hi.', 'शनि ने नमस्ते कहा।'],
    ['telescope', 'A shooting star!', 'टूटता तारा!'],
    ['magic', 'Meet my assistant!', 'मेरे साथी से मिलो!'],
    ['saucer', 'Beam me up!', 'मुझे ऊपर खींचो!'],
    ['dj', 'Your turn to dance.', 'अब तुम नाचो।'],
  ],
  [
    ['butterfly', 'Hold still…', 'ज़रा ठहरो…'],
    ['garden', 'Look what grew!', 'देखो, फूल खिल गया!'],
    ['bubbles', 'Catch a bubble!', 'बुलबुला पकड़ो!'],
    ['snowman', 'A frosty friend!', 'बर्फ़ का दोस्त!'],
    ['rain', 'Room for two!', 'यहाँ दोनों आ जाएँगे!'],
  ],
  [
    ['rockets', 'Race you to the moon!', 'चलो चाँद तक दौड़ लगाएँ!'],
    ['treasure', 'Treasure unlocked!', 'ख़ज़ाना मिल गया!'],
    ['cricket', 'That’s a six!', 'ये लगा छक्का!'],
    ['jetpack', 'Boosters on!', 'उड़ान के लिए तैयार!'],
    ['race', 'Across the finish line!', 'रेस पूरी!'],
  ],
] as const

export type Reaction = { move: (typeof shows)[number][number][0]; side: number; zone: number }
export type ModelControls = {
  label: string
  tap: (x?: number, y?: number) => void
  hold?: () => void
  verticalScroll?: boolean
  reaction?: Reaction
}

export function createReactionCycle() {
  const next = shows.map(() => 0)
  const sides = shows.map(() => -1)
  return (who: number, x = 0.5, y = 0.5): Reaction => {
    const list = shows[who]
    const move = list[next[who]][0]
    next[who] = (next[who] + 1) % list.length
    const zone = y < 0.34 ? 1 : y > 0.69 ? 3 : 0
    const side = Math.abs(x - 0.5) < 0.06 ? -sides[who] : x < 0.5 ? -1 : 1
    sides[who] = side
    return { move, side, zone }
  }
}
export function reactionLine(who: number, r: Reaction, lang: number, locale = '') {
  const translated = reactionLines[locale.split('-')[0]]?.[r.move]
  if (translated) return translated
  return shows[who].find(([id]) => id === r.move)?.[lang === 2 ? 2 : 1] ?? ''
}

const tau = 2 * Math.PI
const { sin, cos } = Math
function ramp(x: number) {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
const arc = (t: number) => Math.max(0, 4 * t * (1 - t))
export const showDuration = 3000
// Place the stressed syllable near the physical payoff. Leave time for the
// first audio buffer and keep the end of the line inside the scene.
const accents: Record<Reaction['move'], number> = {
  skate: 1020,
  snap: 610,
  archery: 1940,
  basket: 1970,
  win: 1100,
  stack: 930,
  clue: 1190,
  experiment: 820,
  planes: 800,
  piano: 1000,
  orbit: 840,
  telescope: 1260,
  magic: 1430,
  saucer: 680,
  dj: 860,
  butterfly: 720,
  garden: 1620,
  bubbles: 1110,
  snowman: 1600,
  rain: 740,
  rockets: 740,
  treasure: 1170,
  cricket: 1340,
  jetpack: 680,
  race: 1520,
}
export function reactionDelay(move: Reaction['move'], duration: number) {
  return Math.max(
    0,
    Math.round(Math.min(showDuration - duration - 240, accents[move] - duration * 0.57 - 90)),
  )
}
// One clock drives both the articulated rig and its props. Prop centres use
// clip coordinates. Positive depth is towards the viewer, behind is negative.
export function reactionPose(who: number, r: Reaction, ms: number) {
  if (ms <= 0 || ms >= showDuration) return
  const t = ms / showDuration
  const at = (start: number, length: number) => ramp((t - start) / length)
  const enter = at(0, 0.15) * ramp((1 - t) / 0.14)
  const beat = (n: number) => sin(n * t * tau)
  const props: PropFrame[] = []
  function put(name: string, x: number, y: number, scale = 1, roll = 0, z = 1.68, yaw = 0, pitch = 0) {
    if (scale * enter > 0.001) props.push({ name, x, y, z, scale: scale * enter, roll, yaw, pitch })
  }
  function burst(x: number, y: number, start: number, size = 0.3) {
    const p = (t - start) / 0.29
    if (p <= 0 || p >= 1) return
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      put('spark', x + cos(a) * size * ramp(p), y + sin(a) * size * ramp(p), arc(p) * 0.67, a + p, 2.48)
    }
  }
  let yaw = 0,
    pitch = 0,
    roll = 0,
    lift = 0,
    wave = 0,
    left = 0,
    book = 0,
    squint = 0,
    smile = 0.38,
    shrink = 0.102,
    shift = 0
  let gazeX = r.side * 0.027,
    gazeY = r.zone === 1 ? 0.032 : r.zone === 3 ? -0.028 : 0
  let rightGrip: number[] | undefined, leftGrip: number[] | undefined
  const hold = (x: number, y: number, z = 1.78) => [x, y, z, enter]
  switch (r.move) {
    case 'skate': {
      const jump = arc((t - 0.23) / 0.48)
      const x = 0.285 * beat(1.5) * enter
      lift = 0.1 + 0.46 * jump - 0.094 * arc((t - 0.1) / 0.13)
      shift = x * 2.5
      roll = -0.19 * beat(1.5) + 0.19 * jump
      yaw = 0.47 * beat(1.5)
      wave = left = 0.32 * beat(2)
      put('board', x, -0.55 + 0.32 * jump, 1, -0.14 * beat(1.5), 1.26, 0, tau * at(0.235, 0.47))
      burst(x, -0.55, 0.71, 0.32)
      break
    }
    case 'snap': {
      const flash = arc((t - 0.37) / 0.12)
      const print = at(0.48, 0.26)
      pitch = 0.14 * print
      wave = 0.71
      left = -0.71
      squint = 0.88 * flash
      lift = 0.12 * flash
      const height = -0.313 + 0.139 * at(0.13, 0.19) - 0.23 * print
      rightGrip = hold(0.39, height - 0.059, 1.82)
      leftGrip = hold(-0.39, height, 1.82)
      put('camera', 0, height, 1.22, -0.07 + 0.15 * print)
      put('spark', -0.21, 0.1, 3.9 * flash, t * 2, 2.3)
      burst(-0.21, 0.1, 0.4, 0.49)
      put('photo', 0.5 * print, -0.44 + 0.55 * print, 1.28 * print, -0.26 * print, 2.12)
      gazeX = 0.048 * print
      break
    }
    case 'archery': {
      const draw = at(0.11, 0.31) * (1 - at(0.46, 0.073))
      const flight = at(0.46, 0.19)
      const anchor = -0.22 * draw
      rightGrip = hold(0.19, -0.188)
      leftGrip = hold(anchor, -0.134, 1.97)
      shift = -0.74
      wave = 0.34
      left = -0.39
      roll = 0.13 * draw - 0.21 * arc((t - 0.46) / 0.14)
      yaw = 0.45
      gazeX = 0.044
      squint = 0.49 * draw
      put('target', 0.718, 0.112, 1, 0, 1.38, -0.56 + 0.19 * arc((t - 0.65) / 0.17))
      put('bow', 0.11, -0.101, 1)
      for (const i of [-1, 1])
        put(
          'string',
          anchor / 2,
          i * 0.205 - 0.101,
          Math.hypot(0.41, 0.22 * draw) / 0.47,
          -i * Math.atan((0.22 * draw) / 0.41),
          1.72,
        )
      put('arrow', anchor + 0.44 + 0.267 * flight, -0.101 + 0.213 * flight, 1, 0, 2.08)
      burst(0.71, 0.112, 0.65, 0.245)
      break
    }
    case 'basket': {
      const p = Math.min(1, Math.max(0, (t - 0.27) / 0.48))
      shift = -0.68
      lift = 0.4 * arc((t - 0.16) / 0.37)
      wave = 1.45 * arc((t - 0.13) / 0.49)
      pitch = -0.31 * arc(p)
      gazeY = 0.04 * arc(p)
      yaw = 0.32
      rightGrip = hold(0.062, -0.147 + 0.173 * arc((t - 0.27) / 0.193))
      put('hoop', 0.691, 0.18, 1, 0, 1.44)
      put(
        'basketball',
        0.088 + 0.604 * Math.min(1, p * 1.28),
        -0.051 + 0.76 * arc(p) - 0.355 * p,
        1,
        -p * 5,
        1.69,
      )
      burst(0.69, 0.19, 0.665, 0.27)
      break
    }
    case 'win': {
      const up = at(0.16, 0.23)
      lift = 0.3 * arc((t - 0.21) / 0.47)
      wave = 1.16 * up
      left = -0.83 * up
      roll = 0.15 * beat(2)
      smile = 0.81
      const height = -0.202 + 0.558 * up + 0.05 * beat(2)
      rightGrip = hold(0.422, height - 0.178, 1.893)
      put('trophy', 0.471, height, 1.11, -0.17 + 0.11 * beat(2))
      for (let i = 0; i < 21; i++) {
        const f = (t - 0.26 - (i % 6) * 0.048) / 0.574
        if (f > 0 && f < 1)
          put(
            'ribbon' + (i % 3),
            (((i * 13) % 21) - 10) * 0.085,
            0.83 - 1.62 * f * f,
            0.88 * arc(f),
            i + f * 6,
            i % 2 ? 2.24 : -1.5,
            i + f * 6,
          )
      }
      break
    }
    case 'stack': {
      shift = -0.42
      pitch = 0.26
      book = 0.18 * beat(3)
      yaw = 0.32
      for (let i = 0; i < 5; i++) {
        const s = 0.05 + i * 0.124
        put(
          'book' + (i % 3),
          0.56 + 0.031 * cos(i * 4),
          0.61 - (1.23 - i * 0.137) * at(s, 0.208) + 0.038 * arc((t - s - 0.208) / 0.084),
          1.08 * at(s, 0.072),
          0.37 * (1 - at(s, 0.2)) + 0.04 * sin(i * 7),
        )
      }
      break
    }
    case 'clue': {
      const sweep = beat(1.5)
      pitch = 0.12
      roll = 0.13 * sweep
      yaw = 0.24 * sweep
      book = -0.06
      for (let i = 0; i < 4; i++)
        put('foot', -0.717 + 0.453 * i, -0.65 + 0.116 * (i % 2), at(0.12 + i * 0.11, 0.13), -1.18)
      put('lens', 0.27 * sweep, 0.032 - 0.45 * at(0.36, 0.34), 1.12, -0.2 + 0.22 * sweep, 2.05)
      break
    }
    case 'experiment': {
      shift = -0.43
      roll = -0.18
      gazeX = 0.044
      book = 0.16
      pitch = 0.15 - 0.34 * at(0.33, 0.29)
      put('flask', 0.506, -0.34, 1.11, 0.07 * beat(5))
      for (let i = 0; i < 8; i++) {
        const p = (t - 0.135 - i * 0.072) / 0.386
        if (p > 0 && p < 1)
          put('foam', 0.51 + 0.176 * sin(i * 2 + p * 4) * p, -0.05 + 0.82 * p, arc(p) * (1 + (i % 3) * 0.27))
      }
      burst(0.528, 0.519, 0.52)
      break
    }
    case 'planes': {
      book = 0.28 * Math.abs(beat(2))
      put('spark', 0, -0.231, 0.48 + 0.31 * beat(5), t)
      yaw = 0.38 * beat(1)
      pitch = -0.164
      for (let i = 0; i < 3; i++) {
        const f = (t - 0.096 - i * 0.19) / 0.45
        if (f > 0 && f < 1)
          put(
            'plane',
            (0.158 + 0.572 * ramp(f * 1.27)) * (i === 1 ? -1 : 1),
            -0.295 + 0.83 * f + 0.203 * arc(f),
            arc(f),
            i === 1 ? 2.57 : 0.62 - 0.77 * f,
          )
      }
      break
    }
    case 'piano': {
      roll = 0.171 * beat(2)
      pitch = 0.17 + 0.132 * beat(5)
      book = 0.096 * beat(5)
      put('piano', 0, -0.538, 1, 0, 1.7, 0, -0.26)
      put('key', 0.104 * (((Math.floor(t * 10) * 3) % 11) - 5), -0.617, 1, 0, 1.89)
      for (let i = 0; i < 6; i++) {
        const f = (t - 0.07 - i * 0.103) / 0.361
        if (f > 0 && f < 1)
          put(
            'note',
            (i % 2 ? 1 : -1) * (0.28 + 0.473 * arc(f / 1.28)),
            -0.44 + 1.14 * f,
            1.195 * arc(f),
            0.36 * sin(i + f * 6),
          )
      }
      break
    }

    case 'orbit': {
      const a = t * tau * 1.33
      yaw = 0.64 * cos(a)
      roll = 0.25 * sin(a)
      wave = 0.86
      left = -wave
      for (let i = 0; i < 2; i++) {
        const b = a + Math.PI * i
        put(
          i ? 'moon' : 'planet',
          0.65 * cos(b),
          0.349 * sin(b) + 0.16 * cos(b),
          0.836 + 0.163 * sin(b),
          -0.7 * cos(b),
          2 * sin(b),
        )
      }
      break
    }
    case 'telescope': {
      const a = 0.59 + 0.18 * beat(1)
      shift = -0.59
      pitch = -a * 0.47
      yaw = 0.56
      roll = -0.23
      gazeY = 0.034
      put('scope', 0.408, -0.03)
      put('tube', 0.408, -0.03, 1, a, 1.88)
      for (let i = 0; i < 5; i++)
        put('spark', 0.81 - 0.337 * i, 0.681 + 0.091 * sin(i * 6.9), 0.71 + 0.32 * sin(i + t * 12), t)
      const s = at(0.25, 0.48)
      put('spark', -0.744 + 1.46 * s, 0.78 - 0.37 * s, 1.65 * arc(s), t * 4)
      break
    }
    case 'magic': {
      const flick = arc((t - 0.188) / 0.26)
      const reveal = at(0.369, 0.194)
      wave = flick
      left = -0.91
      shift = -0.6
      roll = 0.214 - 0.36 * flick
      gazeX = 0.04
      rightGrip = hold(
        0.118 + 0.119 * sin(0.61 - 1.65 * flick),
        0.123 + 0.132 * flick - 0.119 * cos(0.61 - 1.65 * flick),
      )
      put('wand', 0.118, 0.123 + 0.132 * flick, 1, 0.61 - 1.65 * flick)
      put('hat', 0.451, -0.376, 1.17, 0, 2.015)
      put(
        'rabbit',
        0.451,
        -0.409 + 0.172 * reveal + 0.256 * arc((t - 0.375) / 0.358),
        1.26 * reveal,
        0.184 * beat(2),
        1.758,
      )
      burst(0.455, -0.294, 0.347, 0.432)
      break
    }
    case 'saucer': {
      const pull = at(0.245, 0.301) * (1 - at(0.67, 0.159))
      shrink = 0.151 + 0.146 * pull
      lift = -0.44 + 1.48 * pull
      roll = 0.28 * beat(3)
      pitch = -0.28
      wave = 1
      left = -1
      smile = 0.85
      put('saucer', 0.52 * (1 - at(0.01, 0.2)), 0.634 + 0.041 * beat(2), 1.133, -0.084 * beat(2))
      put('beam', 0, -0.084, at(0.149, 0.113) * (1 - at(0.671, 0.15)), 0, -1.81)
      for (let i = 0; i < 7; i++)
        put('spark', 0.376 * cos(i * 2.41), -0.62 + ((t * 1.4 + i * 0.19) % 1), 0.46 * pull, t * 6)
      break
    }
    case 'dj': {
      roll = 0.218 * beat(3)
      pitch = 0.163 * beat(6)
      wave = 0.16 + 0.32 * beat(3)
      left = -0.16 + 0.32 * beat(3)
      rightGrip = hold(0.39 + 0.06 * beat(3), -0.346 + 0.052 * beat(3), 2.02)
      leftGrip = hold(-0.39 + 0.06 * beat(3), -0.346 - 0.052 * beat(3), 2.02)
      put('deck', 0, -0.463, 1, 0, 1.71)
      for (const i of [-1, 1]) {
        put('disc', i * 0.394, -0.463, 1, i * beat(3) * 2, 1.86)
        for (let j = 0; j < 4; j++)
          put(
            'spark',
            i * (0.578 + 0.068 * j),
            -0.153 + 0.138 * (1 + sin(j * 1.5 + 21 * t)),
            0.467 + 0.17 * beat(4),
            t,
          )
      }
      break
    }
    case 'butterfly': {
      const f = at(0.05, 0.52)
      shift = -0.25
      wave = 1.134 * f
      roll = -0.137
      pitch = -0.15 * (1 - f)
      gazeX = 0.05 * f
      rightGrip = hold(0.462, -0.17 + 0.157 * f, 1.34)
      put(
        'butterfly',
        -0.688 + 1.165 * f,
        0.523 - 0.349 * f + 0.153 * sin(f * 12) * (1 - f),
        1.129,
        -0.32 + 0.259 * beat(3),
        1.746,
        1.142 * beat(7),
      )
      put('butterfly', -0.671 + 0.108 * beat(1), 0.265 * beat(1.6), 0.529, 0.42, 1.722, beat(6))
      break
    }
    case 'garden': {
      const grow = at(0.302, 0.401)
      const pour = arc((t - 0.09) / 0.478)
      shift = -0.68
      pitch = 0.26 * pour
      roll = -0.17 * pour
      wave = 0.551 * pour
      gazeX = 0.04
      put('pot', 0.457, -0.558, 1.24)
      rightGrip = hold(
        0.162 - 0.159 * cos(1.21 * pour),
        -0.207 + 0.211 * pour - 0.165 * grow + 0.159 * sin(1.21 * pour),
      )
      put('can', 0.162, -0.207 + 0.211 * pour - 0.165 * grow, 0.96, -1.21 * pour)
      for (let i = 0; i < 4; i++) {
        const f = (t * 5 + i * 0.25) % 1
        put('drop', 0.365 + 0.086 * f, -0.207 - 0.269 * f * f, arc(f) * pour)
      }
      put('flower', 0.449, -0.48 + 0.296 * grow, 1.29 * grow, 0.098 * beat(2), 1.301)
      burst(0.471, 0.131, 0.608)
      break
    }
    case 'bubbles': {
      const puff = arc((t - 0.19) / 0.49)
      yaw = 0.4
      pitch = -0.17
      shift = -0.39
      wave = 0.61
      smile = 0.08
      rightGrip = hold(0.166, -0.294)
      put('loop', 0.224, -0.117, 1.068, -0.24)
      for (let i = 0; i < 6; i++) {
        const f = (t - 0.09 - i * 0.079) / 0.429
        if (f > 0 && f < 1)
          put(
            'bubble',
            0.226 + 0.449 * arc(f * 0.68) + 0.072 * sin(i * 7 + f * 6),
            -0.044 + 0.763 * f - 0.13 * (i % 3),
            arc(f) * (1.31 - (i % 3) * 0.341),
            0.18 * beat(2),
          )
      }
      squint = 0.51 * puff
      burst(0.622, 0.55, 0.536)
      break
    }
    case 'snowman': {
      const build = at(0.074, 0.292)
      const land = at(0.32, 0.287)
      shift = -0.729
      roll = -0.28 * build + 0.37 * land
      wave = 1.11 * arc((t - 0.225) / 0.491)
      pitch = 0.207 * beat(1)
      put('snow', 0.071 + 0.388 * build, -0.681 + 0.254 * build, 1.217 * build, -tau * build)
      put(
        'snowHead',
        0.458,
        0.561 - 0.496 * land + 0.061 * arc((t - 0.607) / 0.14),
        1.217 * at(0.26, 0.123),
        -0.415 * (1 - land),
        1.83,
      )
      for (let i = 0; i < 9; i++)
        put('spark', 0.82 * sin(i * 8.2), 0.824 - 1.453 * ((i * 0.131 + t) % 1), 0.368, t * 3)
      break
    }
    case 'rain': {
      const x = 0.104 * beat(1.6)
      wave = 0.628
      lift = -0.283
      shrink = 0.153
      roll = 0.131 * beat(1.6)
      shift = x * 2.4
      put('umbrella', x + 0.19, 0.412, 1.073, -0.15 + 0.096 * beat(1.6), -0.915)
      for (let i = 0; i < 14; i++) {
        const p = (i * 0.079 + t * 2.8) % 1
        put('drop', 0.821 * sin(i * 6.92) - 0.072 * p, 0.84 - 1.541 * p * p, 0.94 * arc(p), 0, -1.627)
      }
      break
    }
    case 'rockets': {
      roll = -r.side * tau * at(0.195, 0.575)
      lift = 0.241 * arc(t)
      wave = 1.03
      left = -wave
      for (const i of [-1, 1]) {
        const f = at(i === 1 ? 0.204 : 0.078, 0.689)
        const x = i * (0.594 + 0.095 * arc(f)),
          y = -0.59 + 1.151 * f
        put('rocket', x, y, 1, -0.12 * i)
        put('fire', x - 0.034 * i, y - 0.276, (0.84 + 0.165 * beat(9)) * at(0.12, 0.19))
      }
      break
    }
    case 'treasure': {
      const open = at(0.189, 0.232)
      pitch = 0.398 * (1 - open)
      wave = left = 0
      lift = 0.23 * open
      smile = 0.761 * open
      put('chest', 0, -0.538, 1.324, 0, 2.09)
      put('lid', -0.39 * open, -0.236 - 0.061 * open, 1.316, -1.17 * open, 1.3, 0, 0.35 * open)
      for (let i = 0; i < 9; i++) {
        const f = (t - 0.288 - i * 0.04) / 0.388
        if (f > 0 && f < 1)
          put(
            'coin',
            (i % 2 ? 1 : -1) * (0.07 + 0.657 * f),
            -0.429 + (1.07 - 0.061 * (i % 4)) * arc(f),
            0.997 * arc(f),
            f * 2,
            1.65 + i * 0.035,
            f * 9,
          )
      }
      break
    }
    case 'cricket': {
      const swing = at(0.326, 0.207)
      shift = -0.414
      roll = 0.261 - 0.534 * swing
      yaw = -0.309 + 0.799 * swing
      wave = 0.39 + 0.738 * swing
      gazeX = 0.049
      const f = at(0.094, 0.303),
        hit = at(0.397, 0.31)
      rightGrip = hold(0.127, -0.197, 1.84)
      put('bat', 0.127, -0.197, 1.153, -2.48 + 2.15 * swing)
      put(
        'ball',
        0.821 - 0.202 * f + 0.153 * hit,
        -0.379 + 0.18 * arc(f) + 0.384 * hit + 0.708 * arc(hit * 0.655),
        1.048 - 0.728 * hit,
        t * 16,
        1.936,
      )
      burst(0.658, -0.361, 0.397, 0.268)
      break
    }
    case 'jetpack': {
      const thrust = at(0.173, 0.291) * (1 - at(0.653, 0.203))
      lift = -0.113 + 0.612 * thrust
      pitch = -0.259 * thrust
      roll = 0.086 * beat(2)
      wave = 0.19
      left = -wave
      shrink = 0.139
      for (const i of [-1, 1]) {
        const y = -0.144 + 0.23 * thrust + 0.044 * i * beat(2)
        put('booster', i * 0.512, y, 1.124, 0.116 * i, 1.27)
        put('fire', i * 0.542, y - 0.256, (0.6 + thrust) * (0.95 + 0.19 * beat(9)), 0.116 * i)
        put('spark', i * 0.59, y - 0.431 - 0.182 * ((t * 6) % 1), 0.58 * thrust, t * 7)
      }
      break
    }
    case 'race': {
      const x = -0.216 + 0.432 * at(0.05, 0.832)
      shift = x * 2.525
      roll = 0.105 * beat(3)
      lift = 0.147 + 0.054 * beat(7)
      yaw = 0.34
      put('flag', 0.445 - 1.276 * at(0.254, 0.546), 0.012, 1.034, 0.061 * beat(3), -1.66)
      put('car', x, -0.381 + 0.023 * beat(7))
      for (const i of [-1, 1]) put('wheel', x + 0.453 * i, -0.53, 1, -t * 28, 2.054)
      break
    }
  }
  return {
    yaw: yaw * enter,
    pitch: pitch * enter,
    roll: roll * enter,
    lift: lift * enter,
    shift: shift * enter,
    rightGrip,
    leftGrip,
    wave: who === 1 ? 0 : wave * enter,
    left: who === 1 ? 0 : left * enter,
    book: who === 1 ? book * enter : 0,
    gazeX: gazeX * enter,
    gazeY: gazeY * enter,
    squint: squint * enter,
    smile: smile * enter,
    shrink: shrink * enter,
    props,
  }
}
