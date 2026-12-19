export const tabs = ['home', 'chat', 'day', 'play', 'study']
export const duration = { quick: 155, section: 205, route: 250, panel: 270 }

export function transition(from: string, to: string, rtl: boolean) {
  if (!from || from === to) return 'still'
  if (to === 'call' || to === 'game' || to === 'pairs') return 'expand'
  if (from === 'call' || from === 'game' || from === 'pairs') return 'return'
  const a = tabs.indexOf(from)
  const b = tabs.indexOf(to)
  if (a === -1 || b === -1) return 'rise'
  return b > a !== rtl ? 'right' : 'left'
}

export type Movement = ReturnType<typeof transition> | 'swap' | 'sheet' | 'fade'

export function placement(type: Movement) {
  switch (type) {
    case 'still':
      return { x: 0, y: 0, scale: 1, alpha: 1 }
    case 'left':
    case 'right':
      return { x: type === 'left' ? -22 : 22, y: 0, scale: 1, alpha: 0.58 }
    case 'sheet':
      return { x: 0, y: 36, scale: 0.975, alpha: 0.7 }
    case 'expand':
      return { x: 0, y: 16, scale: 0.957, alpha: 0.64 }
    case 'return':
      return { x: 0, y: -6, scale: 1.035, alpha: 0.65 }
    case 'swap':
      return { x: 0, y: 0, scale: 0.84, alpha: 0.42 }
    case 'fade':
      return { x: 0, y: 0, scale: 1, alpha: 0.5 }
    case 'rise':
      return { x: 0, y: 10, scale: 1, alpha: 0.45 }
  }
}

// Use physical layout measurements instead of message counts (a reply can grow in place).
export function nearLatest(content: number, viewport: number, offset: number) {
  return content - viewport - Math.max(0, offset) <= 52
}
