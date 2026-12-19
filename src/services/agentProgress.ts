import type { ActivityStep, Tool } from './chatTools'
import type { Draft } from './connected'
import type { Entry } from './lookups'

type Source = NonNullable<ActivityStep['source']>
type ReviewStep = { source: Source; label: string }
export type AgentReview = {
  kind: 'read' | 'deliver' | 'share' | 'save'
  index: number
  steps: ReviewStep[]
}

// These are display facts only. Never give the UI an executable plan or copy
// provider content, IDs, recipients or message bodies into chat activity.
export function reviewFacts(d: Draft): AgentReview {
  const flow = d.workflow
  const index = flow?.index ?? 0
  const w = d.google
  const kind =
    d.lookup || w?.kind === 'read'
      ? 'read'
      : w?.kind === 'share'
        ? 'share'
        : w?.send || (d.app === 'slack' && !d.item)
          ? 'deliver'
          : 'save'
  const steps = (flow?.steps ?? [{ app: d.app }]).map((s, i) => {
    const current = i === index
    const source = (current && (w?.format || d.lookup?.format)) || s.format || s.app
    let label: string
    if (current && kind === 'read') label = 'Read'
    else if (current && kind === 'share') label = 'Share file'
    else if (current && (d.item || w?.kind === 'edit')) label = 'Save changes'
    else if (current && w?.kind === 'reply' && w.send) label = 'Reply'
    else if (!current && s.read) label = 'Read'
    else if (s.app === 'drive') label = 'Create file'
    else if (s.app === 'calendar') label = 'Add event'
    else if (s.app === 'tasks') label = 'Add a task'
    else if (s.app === 'gmail' && !(current ? w?.send : s.send)) label = 'Save draft'
    else label = 'Send'
    return { source, label }
  })
  return { kind, index, steps }
}

// Finish the active checkpoint in place. A question is a pause, not a failure.
// An unsuccessful attempt stays in the timeline if the student retries.
export function checkpoint(events: ActivityStep[], next: ActivityStep): ActivityStep[] {
  const last = events.at(-1)
  const prior = events.slice(0, -1)
  if (last?.state === 'review') return [...prior, next]
  if (last?.state !== 'working') return [...events.slice(-23), next]
  const ended = Math.max(last.at, next.at)
  if (next.state === 'review' || next.state === 'working')
    return [...prior.slice(-22), { ...last, ended, state: 'done' }, next]
  return [
    ...prior,
    {
      ...last,
      ended,
      state: next.state,
      count: next.count,
      receipt: next.state === 'done' ? next.receipt : undefined,
      label:
        next.state === 'issue' && next.label === 'Check the app before retrying' ? next.label : last.label,
    },
  ]
}

// Only pre-open a review for the exact foreground handoff. This never
// authorizes a write. Editors still validate the complete payload and account.
export function directWriteReview(tool: Tool | undefined, d: Draft | undefined) {
  return !!(
    tool &&
    tool.key === 'connected' &&
    !tool.status &&
    !tool.setupOnly &&
    !tool.goal &&
    d &&
    d === tool.external &&
    !d.lookup &&
    !d.workflow &&
    !d.selections &&
    !d.alert &&
    !d.transferTo &&
    d.google?.kind !== 'read'
  )
}

// A single metadata match can prefill the next review. Never open a body,
// choose among several results, or transfer data from a model-created lookup.
export function singleHandoff(d: Draft, rows: Entry[], account: string, now: number) {
  const flow = d.workflow
  const row = rows[0]
  return !!(
    flow?.guided &&
    flow.metadataOnly &&
    !flow.goal &&
    !flow.occurrence &&
    flow.index === 0 &&
    flow.steps.length === 2 &&
    flow.steps[0].app === d.app &&
    flow.bindings[d.app] === account &&
    d.lookup &&
    !d.lookup.message &&
    !d.lookup.change &&
    !d.alert &&
    rows.length === 1 &&
    row.app === d.app &&
    row.accountId === account &&
    row.expires > now &&
    !!row.text.trim()
  )
}
