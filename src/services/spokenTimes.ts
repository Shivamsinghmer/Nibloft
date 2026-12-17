const units: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
}

export function times(text: string) {
  return text
    .replace(/\b([ap])\.?\s*m\.?(?=\s|$)/gi, '$1m')
    .replace(
      /\b(in|for|at|after|to) (an?|[a-z]+)(?:[ -]((?!(?:minutes?|hours?|am|pm)\b)[a-z]+))?(?= (?:minutes?|hours?|am|pm)\b|$)/gi,
      (whole, pre: string, a: string, b?: string) => {
        const first = /^an?$/i.test(a) ? 1 : units[a.toLowerCase()]
        if (!first) return whole
        if (!b) return pre + ' ' + first
        const second = units[b.toLowerCase()]
        if (!second) return whole
        if (first >= 20 && first % 10 === 0 && second < 10) return pre + ' ' + (first + second)
        if (first <= 12 && second < 60) return pre + ' ' + first + ':' + String(second).padStart(2, '0')
        return whole
      },
    )
    .replace(/\bafter (\d+ (?:minutes?|hours?))\b/i, 'in $1')
}
