const tau = 2 * Math.PI
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export const duration = {
  idle: 0,
  hello: 1.6,
  listen: 3,
  think: 2.6,
  talk: 2.8,
  celebrate: 2.1,
  special: 2.45,
}
const motions = { idle: 0, hello: 1, listen: 2, think: 5, talk: 1, celebrate: 4, special: 4 }
export function pose(index, action, t, pointerX = 0, pointerY = 0) {
  const p = clamp(t / (duration[action] || 1))
  const envelope = Math.sin(p * Math.PI) ** 2
  const magic = action === 'special',
    dash = magic && index === 4,
    lumi = magic && index === 3
  const turn = dash ? ease((p - 0.17) / 0.59) : 0
  const wave = action === 'hello' ? envelope * (1.02 + 0.46 * Math.sin(p * tau * 3)) : 0
  const leap = ease((p - 0.11) / 0.3) * (1 - ease((p - 0.58) / 0.31))
  const roll = dash ? -0.26 * envelope - tau * turn : lumi ? 0.29 * Math.sin(tau * p * 1.8) * envelope : 0
  const lift = dash
    ? 0.42 * leap - 0.14 * Math.sin(Math.PI * clamp(p / 0.19))
    : 0.18 * envelope * Math.sin(p * 3 * Math.PI)
  const mouth =
    action === 'talk' || lumi || dash
      ? {
          open:
            envelope *
            (action === 'talk' ? 0.14 + 0.78 * Math.abs(Math.sin(t * 15) * Math.cos(t * 5)) : 0.52),
          wide: 0.54 + 0.34 * Math.sin(28 * t),
        }
      : undefined
  return {
    roll,
    lift,
    wave,
    gazeX: pointerX * 0.041,
    gazeY: -pointerY * 0.029,
    yaw:
      pointerX * 0.28 +
      (lumi ? 0.44 * Math.sin(p * tau) * envelope : dash ? 0.42 * Math.sin(p * tau * 1.5) * envelope : 0),
    pitch: pointerY * 0.13 + (dash ? -0.27 * leap : lumi ? -0.12 * envelope : 0),
    motion: motions[action],
    mouth,
    beat: action === 'idle' ? 1 : p,
    touch: magic && !dash && !lumi ? p : 1,
  }
}
export function effects(ctx, index, action, seconds) {
  const w = ctx.canvas.width
  ctx.clearRect(0, 0, w, w)
  const p = seconds / duration[action]
  if (!(p > 0 && p < 1) || !['special', 'celebrate'].includes(action)) return
  const bubbles = index === 3 && action === 'special'
  ctx.save()
  ctx.scale(w, w)
  if (index === 4 && action === 'special') {
    ctx.save()
    ctx.translate(0.5, 0.455)
    ctx.rotate(-p * 7.6)
    ctx.globalAlpha = Math.sin(p * Math.PI) ** 2
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = [0.012, 0.006, 0.003][i]
      ctx.strokeStyle = ['#ffe5a1', '#98f1ff', '#fff'][i]
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(0, 0, 0.365 + 0.026 * i, 0.5 * i, 2.52 + 0.18 * i)
      ctx.stroke()
    }
    ctx.restore()
  }
  for (let i = 0; i < 20; i++) {
    const q = clamp((p - (i % 6) * 0.058) / 0.7)
    if (q <= 0 || q >= 1) continue
    const side = i % 2 ? 1 : -1
    const x = 0.5 + side * (0.24 + 0.165 * Math.sin(q * Math.PI * 0.8) + 0.055 * Math.sin(i * 93 + q * 6))
    const y =
      0.64 + Math.cos(i * 65) * 0.085 - (bubbles ? q * 0.64 : Math.sin(q * 2.85) * (0.48 + (i % 5) * 0.035))
    const r = (0.014 + (i % 5) * 0.005) * Math.sin(q * Math.PI) ** 0.42
    ctx.save()
    ctx.translate(x, y)
    ctx.globalAlpha = Math.min(1, Math.sin(q * Math.PI) * 2.1)
    if (bubbles) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, '#effdff0c')
      g.addColorStop(0.73, '#73edff60')
      g.addColorStop(1, '#ffd1f5')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, tau)
      ctx.fill()
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 0.003
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.69, 3.35, 4.61)
      ctx.stroke()
    } else {
      ctx.rotate(i + q * tau)
      ctx.fillStyle = ['#ffda54', '#fffdf6', '#9af9ff', '#ff93bf'][i % 4]
      ctx.beginPath()
      for (let j = 0; j < 8; j++) {
        const a = (j * tau) / 8,
          dist = j % 2 ? r * 0.32 : r
        ctx.lineTo(dist * Math.cos(a), dist * Math.sin(a))
      }
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}
