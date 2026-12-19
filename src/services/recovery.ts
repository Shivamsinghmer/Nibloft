export type ChatFailure = 'stopped' | 'timeout' | 'access' | 'network' | 'edit' | 'credits'
export type CallExit = 'background' | 'failed' | 'limit' | 'credits'
export type PauseReason = 'background' | 'stopped' | 'network' | 'timeout'

export function chatFailure(stopped: boolean, aborted: boolean, reason: string): ChatFailure {
  if (stopped) return 'stopped'
  if (aborted) return 'timeout'
  if (reason === 'access') return 'access'
  if (reason === 'credits') return 'credits'
  return reason === 'connection' ? 'network' : 'edit'
}

// Never silently replace what was typed while the first response was pending.
export function recoverText(current: string, previous: string) {
  return { draft: previous, other: current.trim() && current.trim() !== previous.trim() ? current : '' }
}

export function unfinished<T extends { run?: string; done?: boolean; result?: string }>(
  items: T[],
  run: string,
) {
  return items.filter((item) => item.run === run && !item.result && !item.done)
}

export function connectionIssue(reason: string) {
  switch (reason) {
    case 'timeout':
      return 'Response timed out'
    case 'stale':
      return 'Read again'
    case 'unsupported':
      return 'Only files authorized for Nibloft'
    case 'rejected':
      return 'Could not save changes.'
    case 'unavailable':
      return 'No readable text'
    case 'membership':
      return 'Invite Nibloft to this channel'
    case 'unconfigured':
      return 'Setup pending'
    case 'cancelled':
      return 'Sign-in cancelled'
    case 'expired':
      return 'Sign-in expired'
    case 'access':
      return 'Live replies'
    default:
      return 'Couldn’t connect. Try again.'
  }
}

// Once a write has started, dismissing the sheet cannot prove cancellation.
// Receipts from earlier steps must never become an invitation to replay them.
export function interruptedReview(writing: boolean, hasReceipt: boolean) {
  return writing ? 'unknown' : hasReceipt ? 'dismissed' : undefined
}

// Bound read-only generation, even if the platform fetch implementation ignores abort.
// A timed-out result can never be delivered to the caller. Never use this to retry a write.
export async function boundedReply<T>(
  parent: AbortSignal,
  work: (signal: AbortSignal) => Promise<T>,
  ms = 34000,
): Promise<T> {
  if (parent.aborted) throw Error('cancelled')
  const job = new AbortController()
  const cancel = () => job.abort()
  parent.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, ms)
  try {
    const interrupted = new Promise<never>((_, reject) => {
      job.signal.addEventListener('abort', () => reject(Error(parent.aborted ? 'cancelled' : 'timeout')), {
        once: true,
      })
    })
    return await Promise.race([interrupted, work(job.signal)])
  } finally {
    parent.removeEventListener('abort', cancel)
    clearTimeout(timer)
  }
}
