import type { Account, AppKey, Draft } from './connected'
import type { Tool } from './chatTools'
import type { Entry } from './lookups'
import { selectSource } from './workflows.ts'

// A spoken or typed, fully specified lookup can skip the planning editor.
// Never start background/scheduled actions or treat an AI reply as consent.
export function directReview(tool?: Tool) {
  const d = tool?.external
  if (
    !tool?.goal ||
    tool.status ||
    tool.key !== 'connected' ||
    !d?.lookup ||
    !d.workflow ||
    d.workflow.index !== 0 ||
    d.workflow.occurrence ||
    d.workflow.steps.length < 2 ||
    d.workflow.steps[0].app !== d.app ||
    d.lookup.message ||
    d.alert
  )
    return
  return { ...d, workflow: { ...d.workflow, guided: true } }
}

export function canReadSingle(d: Draft) {
  return !!(
    d.app === 'gmail' &&
    d.workflow?.guided &&
    d.workflow.index === 0 &&
    d.lookup?.query?.trim() &&
    !d.lookup.message &&
    !d.workflow.occurrence
  )
}

export function freezeReview(d: Draft, accounts: Partial<Record<AppKey, Account | null>>): Draft {
  if (!d.workflow?.guided) return d
  const bindings = { ...d.workflow.bindings }
  for (const { app } of d.workflow.steps) {
    const a = accounts[app]
    if (a && !bindings[app] && (app === d.app || a.twoWay || app === 'tasks' || app === 'calendar'))
      bindings[app] = a.id
  }
  return { ...d, workflow: { ...d.workflow, bindings } }
}

// Resolve only a single explicitly approved match. Never pick the first of
// several candidates. Fetch the exact message on the original account.
export async function prepareMailStep(
  d: Draft,
  row: Entry,
  accountId: string,
  read: (lookup: Draft) => Promise<Entry[]>,
  now = Date.now,
) {
  if (
    !d.workflow?.guided ||
    d.app !== 'gmail' ||
    row.app !== 'gmail' ||
    !d.lookup ||
    row.accountId !== accountId ||
    row.expires <= now() ||
    !row.id
  )
    throw Error('stale')
  const { id, app, expires } = row
  const result = await read({ ...d, lookup: { message: { id, app, accountId, expires } } })
  const full = result[0]
  if (
    result.length !== 1 ||
    !full ||
    full.id !== id ||
    full.accountId !== accountId ||
    full.text !== row.text ||
    full.sender !== row.sender ||
    full.app !== 'gmail' ||
    expires <= now()
  )
    throw Error('stale')
  if (!full.body) throw Error('unavailable')
  return selectSource(d, { ...row, body: full.body }, accountId, now())
}
