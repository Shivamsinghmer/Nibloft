import type { Task } from '../model'
import type { Action } from './actions'
import type { Tool } from './chatTools'
import { times } from './callActions.ts'
import { reminderAnswer } from './callQuestions.ts'

// Use the task that was actually saved, even when its title was edited
// during review. A plan with several tasks never supplies an implicit target.
function recentTask(previous: Action | undefined, tasks: Task[], now: number) {
  if (
    !previous ||
    !('status' in previous) ||
    previous.status !== 'saved' ||
    !previous.savedAt ||
    previous.savedAt > now ||
    now - previous.savedAt > 600000
  )
    return
  const matches =
    previous.type === 'plan' && previous.steps.length === 1
      ? tasks.filter((task) => task.run === previous.id)
      : previous.type === 'tool' && previous.key === 'reschedule'
        ? tasks.filter((task) => task.id === previous.taskId)
        : []
  if (matches.length === 1 && !matches[0].done) return matches[0]
}

export function changedTime(value: string, task: Task, now: number) {
  const when = value
    .toLowerCase()
    .trim()
    .replace(/[.!?।]+$/u, '')
    .replace(/^(?:at )?(.+) tomorrow$/, 'tomorrow at $1')
  const shift = /^(.+?) (later|earlier)$/.exec(when)
  if (shift) {
    const delay = /^in (\d{1,4}) (minutes?|hours?|mins?|hrs?)$/.exec(times('in ' + shift[1]))
    if (!task.due || !delay || !Number(delay[1])) return
    const amount = +delay[1] * (/^h/.test(delay[2]) ? 60 : 1) * 60000
    const target = task.due + (shift[2] === 'later' ? amount : -amount)
    if (target > now && target <= now + 366 * 86400000) return target
    return
  }
  if (/^tomorrow$/.test(when) && task.due) {
    const target = new Date(now)
    const prior = new Date(task.due)
    target.setDate(target.getDate() + 1)
    target.setHours(prior.getHours(), prior.getMinutes(), 0, 0)
    if (target.getHours() === prior.getHours()) return +target
    return
  }
  const normalized = times(
    /^(?:at|in|after|tomorrow|कल|kal|शाम|सुबह|रात|subah|shaam|raat) /u.test(when)
      ? when.replace(/^tomorrow (?!at )/, 'tomorrow at ')
      : / (?:बाद|baad)$/u.test(when)
        ? when
        : 'at ' + when,
  )
  if (/^(?:tomorrow )?at (?:[1-9]|1[012]):\d{2}$/.test(normalized)) return
  const due = reminderAnswer(task.name, normalized, now)?.steps[0]?.due
  return due && due > now && due <= now + 366 * 86400000 ? due : undefined
}

export function taskFollowUp(
  raw: string,
  previous: Action | undefined,
  tasks: Task[],
  now: number,
): Tool | undefined {
  const text = raw
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.?!।]+$/u, '')
    .replace(/^(?:(?:hey )?(?:inky|folio|zippy)[, ]+)?(?:please |can you |could you )?/, '')
    .replace(/^(?:इसे|इसको|उसे|उसको) (?:पूरा|डन) (?:कर दो|करदो)$/u, 'mark it done')
    .replace(/^(?:ise|isse|isko|usko) (?:done|complete) (?:kar do|kardo)$/, 'mark it done')
    .replace(/^(?:ये|यह|इस|वो) रिमाइंडर (?:हटा दो|हटाओ|बंद कर दो)$/u, 'cancel that reminder')
    .replace(/^(?:ye|yeh|wo|woh) reminder (?:hata do|hatao|cancel kar do)$/, 'cancel that reminder')
    .replace(
      /^(?:इसे|इसको|उसे|उसको|ise|isse|isko|usko) (.+?) (?:के लिए |ke liye )?(?:कर दो|करदो|kar do|kardo)$/u,
      'move it to $1',
    )
    .replace(/^(?:push|move) (it|that reminder) back (?:by )?(.+)$/, 'move $1 $2 later')
    .replace(/^(?:push|move) (it|that reminder) by (.+?(?:minutes?|hours?|mins?|hrs?))$/, 'move $1 $2 later')
  const target = '(?:it|(?:that|this|the) (?:task|reminder)|that|this)'
  const done = new RegExp(
    '^(?:mark ' + target + ' (?:as )?(?:done|complete|completed)|complete ' + target + ')$',
  ).test(text)
  const remove = /^(?:cancel|remove|delete) (?:that|this|the|the last) reminder$/.test(text)
  const change = new RegExp(
    '^(?:(?:move|reschedule|change|push|make) ' +
      target +
      '(?: (?:to|for|by))?|actually,? (?:make it|change it to))(?: (.+))?$',
  ).exec(text)
  const named = /^(?:move|reschedule|change) (?:my |the )?(?:task|reminder) (.+?) (?:to|by) (.+)$/.exec(text)
  if (!done && !remove && !change && !named) return
  let task = recentTask(previous, tasks, now)
  if (named) {
    const matches = tasks.filter(
      (item) => !item.done && item.name.normalize('NFKC').trim().toLowerCase() === named[1],
    )
    if (matches.length !== 1) return { type: 'tool', key: 'day' }
    task = matches[0]
  }
  if (!task || task.daily) return
  if (done) return taskProposal(task, 'complete')
  if (remove && task.alarm) return { ...taskProposal(task, 'reschedule'), clearAlert: true }
  if (!change && !named) return
  const value = named?.[2] || change?.[1]
  if (!value && /^(?:actually,? )?make it$/.test(text)) return
  const due = value ? changedTime(value, task, now) : undefined
  if (
    value &&
    !due &&
    !/^(?:later|earlier|tomorrow)$/.test(value) &&
    !/^at \d\d?(?::\d\d)?$/.test(times('at ' + value.replace(/^(?:tomorrow )?(?:at )?/, '')))
  )
    return
  return { ...taskProposal(task, 'reschedule'), newDue: due }
}

export function taskProposal(task: Task, key: 'complete' | 'reschedule'): Tool {
  return {
    type: 'tool',
    key,
    taskId: task.id,
    expectedDue: task.due,
    expectedAlarm: task.alarm,
    expectedName: task.name,
  }
}

export function matchesTask(tool: Tool, task: Task) {
  return (
    tool.taskId === task.id &&
    (tool.expectedName === undefined ||
      (!task.done &&
        !task.daily &&
        task.name === tool.expectedName &&
        task.due === tool.expectedDue &&
        task.alarm === tool.expectedAlarm))
  )
}
