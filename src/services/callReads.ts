import type { Tool } from './chatTools'
import { matches, type Account, type AppKey } from './connected.ts'
import { validDay } from './lookups.ts'

type Accounts = Partial<Record<AppKey, Account | null>>

// Only direct list requests from a final caller turn qualify. No planned,
// scheduled, transfer, edit, message-body or assistant-generated requests.
export function directCallRead(tool?: Tool) {
  const d = tool?.external
  if (
    !tool ||
    tool.key !== 'connected' ||
    tool.goal ||
    tool.status ||
    tool.continuation ||
    !d?.lookup ||
    d.text ||
    d.day ||
    d.clock ||
    d.item ||
    d.alert ||
    d.workflow ||
    d.google ||
    d.selections ||
    d.from ||
    d.sourceId ||
    d.transferTo ||
    Object.keys(d.lookup).some((k) => k !== 'day')
  )
    return false
  if (d.app === 'slack') return !d.lookup.day
  return d.app === 'calendar' && !d.channel && (!d.lookup.day || validDay(d.lookup.day))
}

// One instance per live call. No access tokens, result rows or persistent flags.
export function callReads() {
  const lifetime = new AbortController()
  let pending: Tool | undefined
  let deadline = 0
  let generation = 0
  let allowed = new Set<string>()
  const end = () => {
    pending = undefined
    allowed.clear()
    lifetime.abort()
  }
  return {
    end,
    offer(tool: Tool, now = Date.now()) {
      generation++
      pending = !lifetime.signal.aborted && directCallRead(tool) ? tool : undefined
      deadline = now + 120000
    },
    take(tool: Tool, accounts: Accounts, now = Date.now()) {
      if (pending !== tool || lifetime.signal.aborted) return
      pending = undefined
      if (now >= deadline || !directCallRead(tool)) return
      const d = tool.external!
      const scopes = (['calendar', 'slack'] as const).flatMap((app) => {
        const a = accounts[app]
        if (!a?.id || !a.label || (app === 'slack' && (!a.twoWay || !a.channel))) return []
        const channel = app === 'slack' ? a.channel : undefined
        return [{ app, label: a.label, channel, key: JSON.stringify([app, a.id, a.label, channel]) }]
      })
      const requested = scopes.find((s) => s.app === d.app)
      if (!requested || !matches(d, accounts[d.app]!)) return
      const expires = deadline
      const signal = lifetime.signal
      const request = generation
      const valid = (at = Date.now()) => !signal.aborted && request === generation && at < expires
      return {
        scopes,
        signal,
        valid,
        permitted: allowed.has(requested.key),
        allow(at = Date.now()) {
          if (!valid(at)) return false
          allowed = new Set(scopes.map((s) => s.key))
          return true
        },
      }
    },
  }
}
export type CallRead = NonNullable<ReturnType<ReturnType<typeof callReads>['take']>>
