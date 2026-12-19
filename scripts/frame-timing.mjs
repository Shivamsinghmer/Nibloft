import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'

// Read only the process-wide frame counters. No screenshots, logcat or UI text.
function sample() {
  const data = execFileSync('adb', ['-d', 'shell', 'dumpsys', 'gfxinfo', 'app.nibloft.companion'], {
    encoding: 'utf8',
  })
  const bins = [...(data.match(/^HISTOGRAM:(.*)$/m)?.[1] ?? '').matchAll(/(\d+)ms=(\d+)/g)]
  const since = data.match(/^Stats since: (\d+)/m)?.[1]
  const missed = data.match(/^Janky frames: (\d+)/m)?.[1]
  if (!bins.length || !since || !missed) throw Error('Open Nibloft on the USB phone first.')
  return { since, missed: Number(missed), histogram: new Map(bins.map(([, k, n]) => [Number(k), Number(n)])) }
}
const seconds = Number(process.argv[2] ?? 10)
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300) throw Error('Use 1 to 300 seconds.')
const start = sample()
console.log('Recording for ' + seconds + ' seconds. Try a tab switch or sheet now.')
await wait(seconds * 1000)
const end = sample()
if (start.since !== end.since) throw Error('Android reset the counters. Repeat the run.')
const frames = []
for (const [ms, count] of end.histogram) {
  const delta = count - start.histogram.get(ms)
  if (!(delta >= 0)) throw Error('Histogram changed. Repeat the run.')
  for (let i = 0; i < delta; i++) frames.push(ms)
}
if (!frames.length) throw Error('No new frames. Keep Nibloft visible during the run.')
frames.sort((a, b) => a - b)
console.log({
  frames: frames.length,
  missed: end.missed - start.missed,
  p95Ms: frames[Math.ceil(frames.length * 0.95) - 1],
  peakMs: frames.at(-1),
  over32Ms: frames.filter((ms) => ms > 32).length,
})
