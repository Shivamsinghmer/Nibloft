import type { Tool } from './chatTools'
import { connectedProposal, matches, type Account, type AppKey, type Draft } from './connected.ts'
import { directReview } from './guidedReview.ts'
import { validDay, type Entry } from './lookups.ts'
import { formatKeys } from './workspace.ts'
import { validSearch } from './googleReads.ts'

type Accounts = Partial<Record<AppKey, Account | null>>

// Only locally routed searches and lists. Previews use a separate path bound
// to a selected result, never a message or file ID supplied by a prompt.
export function directRead(tool?: Tool) {
  const d = tool?.external
  if (
    !tool ||
    tool.key !== 'connected' ||
    tool.setupOnly ||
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
    d.selections ||
    d.from ||
    d.sourceId ||
    d.transferTo
  )
    return false
  const keys = Object.keys(d.lookup)
  if (d.app === 'drive' || d.app === 'gmail') {
    if (d.channel || !validSearch(d.lookup.query)) return false
    if (d.app === 'gmail') return !d.google && keys.every((k) => k === 'query')
    const w = d.google
    if (
      w &&
      (w.kind !== 'read' ||
        w.source ||
        w.prompt ||
        w.body ||
        w.to ||
        w.title ||
        w.target ||
        w.send ||
        w.savedDraft ||
        w.format !== d.lookup.format)
    )
      return false
    return (
      keys.every((k) => k === 'query' || k === 'format') &&
      (!d.lookup.format || formatKeys.includes(d.lookup.format))
    )
  }
  if (d.google) return false
  if (d.app === 'slack') return !keys.length
  if (d.channel) return false
  if (d.app === 'tasks') return !keys.length
  return d.app === 'calendar' && keys.every((k) => k === 'day') && (!d.lookup.day || validDay(d.lookup.day))
}

// Only the initial list from a locally parsed user instruction qualifies.
// Reconstruct it from the same command so model plans, reminders, modified
// queries and resumed steps cannot use a foreground grant.
export function planSource(tool: Tool, now = Date.now()) {
  const draft = directReview(tool, now)
  if (
    !draft ||
    !tool.goal ||
    tool.setupOnly ||
    tool.continuation ||
    draft.workflow.goal ||
    draft.workflow.expires ||
    draft.workflow.occurrence ||
    draft.workflow.link ||
    Object.keys(draft.workflow.bindings).length
  )
    return
  const local = connectedProposal(tool.goal, 5, now)
  if (!local?.goal || JSON.stringify(local.external) !== JSON.stringify(tool.external)) return
  return isSearchStep(draft) ? draft : undefined
}
function isSearchStep(draft: Draft) {
  return directRead({ type: 'tool', key: 'connected', external: { ...draft, workflow: undefined } })
}

function scopesFor(accounts: Accounts) {
  return (['calendar', 'tasks', 'gmail', 'drive', 'slack'] as const).flatMap((app) => {
    const a = accounts[app]
    if (!a?.id || !a.label || (app === 'slack' && (!a.twoWay || !a.channel))) return []
    const channel = app === 'slack' ? a.channel : undefined
    return [{ app, label: a.label, channel, key: JSON.stringify([app, a.id, a.label, channel, !!a.twoWay]) }]
  })
}

// One instance per foreground chat or call. No access tokens or persistent flags.
export function sessionReads() {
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
  function requestFor(app: AppKey, accounts: Accounts, expires: number) {
    const scopes = scopesFor(accounts)
    const requested = scopes.find((s) => s.app === app)
    if (!requested || lifetime.signal.aborted) return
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
  }
  return {
    end,
    offer(tool: Tool, now = Date.now()) {
      generation++
      pending = !lifetime.signal.aborted && (directRead(tool) || planSource(tool, now)) ? tool : undefined
      deadline = now + 120000
    },
    take(tool: Tool, accounts: Accounts, now = Date.now()) {
      if (pending !== tool || lifetime.signal.aborted) return
      pending = undefined
      if (now >= deadline) return
      const d = directRead(tool) ? tool.external : planSource(tool, now)
      if (!d) return
      const account = accounts[d.app]
      if (!account || !matches(d, account)) return
      return requestFor(d.app, accounts, deadline)
    },
    // An explicit press of Read again can change the query, never its service.
    refresh(tool: Tool, draft: NonNullable<Tool['external']>, accounts: Accounts, now = Date.now()) {
      const a = accounts[draft.app]
      if (!a || !draft.lookup || tool.external?.app !== draft.app || !matches(draft, a)) return
      if (draft.workflow) {
        const initial = planSource(tool, now)
        const flow = draft.workflow
        // The UI adds its own timestamp after the first approved lookup.
        const { anchor, ...lookup } = draft.lookup
        if (
          !initial ||
          !flow.guided ||
          flow.index !== 0 ||
          flow.goal ||
          flow.occurrence ||
          flow.expires ||
          (anchor !== undefined && !Number.isFinite(anchor)) ||
          !isSearchStep({ ...draft, lookup }) ||
          flow.metadataOnly !== initial.workflow.metadataOnly ||
          JSON.stringify(flow.steps) !== JSON.stringify(initial.workflow.steps) ||
          (flow.bindings[draft.app] && flow.bindings[draft.app] !== a.id)
        )
          return
      } else if (!directRead(tool) || !directRead({ ...tool, external: draft })) return
      return requestFor(draft.app, accounts, now + 120000)
    },
    preview(row: Entry, accounts: Accounts, now = Date.now()) {
      if (
        (row.app !== 'gmail' && row.app !== 'drive') ||
        !row.id ||
        !(row.expires > now) ||
        row.accountId !== accounts[row.app]?.id ||
        row.savedMail ||
        (row.app === 'drive' && !accounts.drive?.twoWay)
      )
        return
      return requestFor(row.app, accounts, Math.min(row.expires, now + 120000))
    },
  }
}
export type ReadRequest = NonNullable<ReturnType<ReturnType<typeof sessionReads>['take']>>

// The sheet and its chat/call can end independently while the provider is reading.
export async function withReadSignal<T>(
  sheet: AbortSignal,
  access: ReadRequest | undefined,
  read: (signal: AbortSignal) => Promise<T>,
) {
  if (sheet.aborted || (access && !access.valid())) throw Error('stale')
  const controller = new AbortController()
  const abort = () => controller.abort()
  sheet.addEventListener('abort', abort)
  access?.signal.addEventListener('abort', abort)
  try {
    const result = await read(controller.signal)
    if (controller.signal.aborted || (access && !access.valid())) throw Error('stale')
    return result
  } finally {
    sheet.removeEventListener('abort', abort)
    access?.signal.removeEventListener('abort', abort)
  }
}
