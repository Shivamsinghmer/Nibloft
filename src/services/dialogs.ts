import type { AlertButton } from 'react-native'

export type Detail = { icon: string; label: string; value: string; active: boolean }
export type Dialog = {
  review?: import('./agentProgress').AgentReview
  activity?: import('./chatTools').ActivityStep[]
  details?: readonly Detail[]
  id: number
  title: string
  message?: string
  buttons: readonly AlertButton[]
}
let sequence = 0
const queue: Dialog[] = []
const listeners = new Set<() => void>()
export function subscribeDialogs(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function notify() {
  for (const listener of listeners) listener()
}
export const currentDialog = (): Dialog | undefined => queue[0]

// Keep callbacks in memory only. Each decision belongs to exactly one prompt.
export const Alert = {
  alert(
    title: string,
    message?: string,
    buttons?: AlertButton[],
    details?: Detail[],
    activity?: Dialog['activity'],
    review?: Dialog['review'],
  ) {
    const last = queue.at(-1)
    if (!buttons?.length && last && !last.buttons.length && last.title === title && last.message === message)
      return
    queue.push({
      id: ++sequence,
      title,
      activity,
      review,
      message,
      details: details?.map((d) => ({ ...d })),
      buttons: buttons?.map((b) => ({ ...b })) ?? [],
    })
    if (queue.length === 1) notify()
  },
}
export function discardDialogs() {
  queue.length = 0
  notify()
}
export function decideDialog(dialog: Dialog, index?: number) {
  if (queue[0] !== dialog) return
  const choice =
    index === undefined ? dialog.buttons.find((b) => b.style === 'cancel') : dialog.buttons[index]
  if (index !== undefined && !choice) return
  queue.shift()
  notify()
  choice?.onPress?.()
}
