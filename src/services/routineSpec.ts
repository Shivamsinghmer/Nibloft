import type { AppKey } from './connected'
import type { Format } from './workspace'
import type { Sources } from './day'

export type RouteKey = AppKey | Format
export type Automation = { plan?: true; route?: RouteKey[]; channel?: string }
export type ScheduleRequest = { apps: AppKey[]; automation: Automation }
export function service(key: RouteKey): AppKey {
  return key === 'docs' || key === 'sheets' || key === 'slides' ? 'drive' : key
}

// Persist only capabilities, never commands, subjects, content, recipients or approval state.
export function decodeAutomation(value: unknown, ids: Sources): Automation | undefined {
  if (!value || typeof value !== 'object' || !Object.values(ids).some(Boolean)) return
  const { plan, route, channel } = value as Automation
  const result: Automation = plan === true ? { plan: true } : {}
  if (
    Array.isArray(route) &&
    route.length >= 2 &&
    route.length <= 5 &&
    route.every(
      (k) =>
        typeof k === 'string' &&
        ['calendar', 'tasks', 'slack', 'gmail', 'drive', 'docs', 'sheets', 'slides'].includes(k),
    ) &&
    ids[service(route[0])] &&
    (channel === undefined ||
      (typeof channel === 'string' && /^#[\w-]{1,80}$/.test(channel) && route.includes('slack')))
  ) {
    result.route = [...route]
    if (channel) result.channel = channel
  }
  return result.plan || result.route ? result : undefined
}
