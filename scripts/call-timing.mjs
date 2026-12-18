import { createInterface } from 'node:readline'

// Accept only Android NibloftTiming records. Discard every other line without logging it.
const events = new Map()
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const match =
    /\bNibloftTiming(?:\(\s*\d+\))?\s*:\s*(reply|recognition|socket|http|interrupt|failed|empty|routed|recovered|superseded|stop) ms=(\d{1,5})\s*$/.exec(
      line,
    )
  if (!match || +match[2] > 30000) continue
  const list = events.get(match[1]) ?? []
  list.push(+match[2])
  events.set(match[1], list)
}
const summary = {}
for (const [event, times] of events) {
  times.sort((a, b) => a - b)
  const percentile = (p) => times[Math.ceil(p * times.length) - 1]
  summary[event] = {
    count: times.length,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    maxMs: times.at(-1),
  }
}
const replies = events.get('reply') ?? []
console.log(
  JSON.stringify(
    {
      events: summary,
      playbackBelowOneSecond: replies.filter((ms) => ms < 1000).length,
      measuredReplies: replies.length,
    },
    null,
    2,
  ),
)
if (!replies.length) process.exitCode = 1
