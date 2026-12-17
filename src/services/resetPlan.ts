export const resetMarker = 'nibloft.reset.pending.v1'

export function ownedData(keys: readonly string[]) {
  return keys.filter(
    (k) => k === 'nibloft.mobile.v1' || /^nibloft\.(?:note\.v1|(?:pairs|study|cards)\.1)\./.test(k),
  )
}

type Steps = {
  mark: () => Promise<void>
  drain: () => Promise<void>
  stopAlerts: () => Promise<void>
  forget: () => Promise<void>
  clear: () => Promise<void>
  finish: () => Promise<void>
}

// The only caller starts after confirmation or recovery of a previously
// confirmed reset. Each step is idempotent, with the marker removed last.
export async function resetPlan(steps: Steps) {
  await steps.mark()
  await steps.drain()
  await steps.stopAlerts()
  await steps.forget()
  await steps.clear()
  await steps.finish()
}
