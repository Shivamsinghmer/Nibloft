// Local civil days keep daily puzzles and review dates stable across clock changes.
export function localDay(now: Date) {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000)
}
export type Card = { id: number; front: string; back: string; due: number; interval: number }
export function reviewCard(card: Card, remembered: boolean, today: number): Card {
  const interval = remembered ? Math.min(30, card.interval ? card.interval * 2 : 1) : 0
  return { ...card, interval, due: today + interval }
}
export const faces = [
  'sun',
  'boat',
  'favmusic',
  'rabbit',
  'bolt',
  'star',
  'heart',
  'book',
  'night',
  'jet',
  'map',
  'cap',
  'lantern',
  'shell',
  'feather',
  'balloon',
]
export function pairBoard(day: number, count: number, round: number) {
  let seed = (Math.imul(day, 2654435761) + Math.imul(round, 2246822519) + count) >>> 0
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const j = Math.floor((seed / 4294967296) * (i + 1))
      const t = items[i]
      items[i] = items[j]
      items[j] = t
    }
    return items
  }
  const picked = shuffle([...faces]).slice(0, count)
  return shuffle([...picked, ...picked])
}
export type Round = { first?: number; second?: number; matched: number[]; moves: number }
export const emptyRound: Round = { matched: [], moves: 0 }
export function flip(board: string[], round: Round, index: number): Round {
  const { first, second, matched, moves } = round
  if (!board[index] || index === first || second !== undefined || matched.includes(index)) return round
  if (first === undefined) return { ...round, first: index }
  if (board[first] === board[index]) return { matched: [...matched, first, index], moves: moves + 1 }
  return { ...round, second: index, moves: moves + 1 }
}
