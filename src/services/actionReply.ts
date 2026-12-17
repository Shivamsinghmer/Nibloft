import type { Action } from './actions'
import type { Draft } from './connected'
import type { ActivityStep, Tool } from './chatTools'
import type { Message } from '../model'

// These facts are recorded only after the provider confirms a write.
// Don't keep document text, addresses, file IDs, prompts or URLs in a receipt.
export function receiptFor(d: Draft) {
  const w = d.google
  if (d.lookup || w?.kind === 'read') return
  if (d.app === 'gmail') return w?.send ? 'email' : 'draft'
  if (d.app === 'slack') {
    if (d.item) return 'slackEdit'
    const link = d.workflow?.link
    return link && d.text.split(/\s+/).includes(link) ? 'slackLink' : 'slack'
  }
  if (d.app === 'tasks') return d.item ? 'taskEdit' : 'task'
  if (d.app === 'calendar') return d.item ? 'eventEdit' : 'event'
  if (w?.kind === 'share') return 'share'
  if (w?.kind === 'edit') return 'edit'
  if (w?.kind === 'create') return w.format || 'file'
}

type Receipt = NonNullable<ReturnType<typeof receiptFor>>
export function cancelledStep(d?: Draft): NonNullable<Tool['cancelledStep']> {
  if (!d) return 'other'
  if (d.lookup || d.google?.kind === 'read') return 'read'
  if (d.app === 'slack' && !d.item) return 'slackPost'
  if (d.app === 'gmail' && d.google) return 'mail'
  if (d.app === 'calendar') return 'calendar'
  return 'other'
}
const cancelled = {
  slackPost: [
    'I cancelled the Slack post.',
    'Slack पर पोस्ट करना रद्द कर दिया।',
    'Slack post cancel kar di.',
  ],
  mail: [
    'I cancelled the email. Nothing was sent.',
    'ईमेल रद्द कर दिया। कुछ नहीं भेजा।',
    'Email cancel kar di. Kuch nahi bheja.',
  ],
  calendar: [
    'I cancelled that calendar change.',
    'कैलेंडर में बदलाव रद्द कर दिया।',
    'Calendar ka change cancel kar diya.',
  ],
  read: ['I closed the search.', 'खोज बंद कर दी।', 'Search band kar di.'],
  other: ['I cancelled that step.', 'यह कदम रद्द कर दिया।', 'Ye step cancel kar diya.'],
}
type Translate = (s: string) => string
const confirmations: Record<Receipt, [string, string]> = {
  email: ['I sent the email.', 'Send'],
  draft: ['I saved a draft in Gmail. It hasn’t been sent.', 'Save draft'],
  slack: ['I posted the message on Slack.', 'Send'],
  slackEdit: ['I updated the Slack message.', 'Save changes'],
  slackLink: ['I posted the link on Slack.', 'Send'],
  task: ['I added the task to Google Tasks.', 'Add a task'],
  taskEdit: ['I updated the task in Google Tasks.', 'Save changes'],
  event: ['I added the event to Google Calendar.', 'Add event'],
  eventEdit: ['I updated the event in Google Calendar.', 'Save changes'],
  file: ['I created the file in Google Drive.', 'Create file'],
  docs: ['I created the document in Google Docs.', 'Create file'],
  sheets: ['I created the spreadsheet in Google Sheets.', 'Create file'],
  slides: ['I created the presentation in Google Slides.', 'Create file'],
  share: ['I shared the file.', 'Share file'],
  edit: ['I saved the edits to the file.', 'Save changes'],
}
const services = {
  gmail: 'Gmail',
  slack: 'Slack',
  tasks: 'Google Tasks',
  calendar: 'Google Calendar',
  drive: 'Google Drive',
  docs: 'Google Docs',
  sheets: 'Google Sheets',
  slides: 'Google Slides',
}
const local = {
  remember: 'I saved that to your memory book.',
  complete: 'I marked the task as done.',
  remove: 'I deleted the task.',
  alerts: 'I updated your message alerts.',
  routine: 'I saved your reminder settings.',
  disableRoutine: 'I turned off your daily briefing.',
}
function confirmedSteps(events: ActivityStep[], t: Translate, english: boolean) {
  const completed = events.filter((e) => e.state === 'done' && e.receipt)
  if (completed.length === 2 && completed[0].receipt === 'slides' && completed[1].receipt === 'slackLink')
    return t('I created the presentation and posted its link on Slack.')
  if (!completed.length) return ''
  const lines = completed.map((e) => {
    const [sentence, label] = confirmations[e.receipt!]
    return english ? sentence : [e.source && services[e.source], t(label)].filter(Boolean).join(' · ')
  })
  return english ? lines.join(' ') : [t('I finished that.'), ...lines].join('\n')
}

// Keep the response on the same turn. This preserves call controls and the
// user/assistant pairs used by recentChat without sending tool history to AI.
export function actionReply(action: Action | undefined, t: Translate, lang: number) {
  if (!action || !('status' in action) || !action.status) return ''
  if (action.type === 'plan' && action.status === 'removed') return t('My day') + ' · ' + t('Removed')
  if (action.type === 'plan' && action.voiceReminder) {
    const which = lang === 2 ? 1 : lang === 3 ? 2 : 0
    return action.status === 'saved'
      ? ['Your reminder is set.', 'रिमाइंडर लगा दिया।', 'Reminder set ho gaya.'][which]
      : ['I removed that reminder from My day.', 'रिमाइंडर हटा दिया।', 'Reminder hata diya.'][which]
  }
  const english = lang === 0 || lang === 1
  const voiceLang = lang === 2 ? 1 : lang === 3 ? 2 : 0
  const steps =
    action.type === 'tool' && action.key === 'connected'
      ? confirmedSteps(action.activity || [], t, english)
      : ''
  if (action.type === 'tool' && action.key === 'connected' && action.status !== 'unknown') {
    const last = action.activity?.at(-1)
    if (
      last?.label === 'Search' &&
      last.state === 'done' &&
      last.count === 0 &&
      (action.status === 'saved' || action.cancelledStep === 'read')
    ) {
      const empty =
        last.source === 'calendar' && lang <= 3
          ? [
              'I found no events in that time range.',
              'इस समय में कोई इवेंट नहीं मिला।',
              'Is time mein koi event nahi mila.',
            ][voiceLang]
          : [last.source && services[last.source], t('No results')].filter(Boolean).join(' · ')
      return [steps, empty].filter(Boolean).join(' ')
    }
    if (action.status === 'dismissed' && action.cancelledStep) {
      const reason = lang <= 3 ? cancelled[action.cancelledStep][voiceLang] : t('Cancel') + ' · ' + t('Done')
      return [steps, reason].filter(Boolean).join(' ')
    }
  }
  if (action.status !== 'saved') {
    const reason =
      action.status === 'unknown'
        ? [t('I couldn’t confirm the last step.'), t('Check the app before retrying')].join(' ')
        : t('I stopped here.')
    return [steps, reason].filter(Boolean).join(' ')
  }
  if (action.type === 'plan') return t('I added your plan to My day.')
  if (action.type !== 'tool') return ''
  if (action.selectedResult) return t('What would you like to do?')
  if (action.key === 'reschedule') {
    if (lang === 2)
      return action.clearAlert
        ? 'रिमाइंडर हटा दिया। काम अभी भी मेरी दिनचर्या में है।'
        : 'रिमाइंडर का समय बदल दिया।'
    if (lang === 3)
      return action.clearAlert
        ? 'Reminder hata diya. Task abhi bhi My day mein hai.'
        : 'Reminder ka time badal diya.'
    if (english)
      return action.clearAlert
        ? 'I removed the reminder and kept the task in My day.'
        : 'I updated the reminder time.'
    return [t(action.clearAlert ? 'Remove reminder' : 'Remind me'), t('Done')].join(' · ')
  }
  if (steps) return steps
  if (english && action.key === 'audio') return action.enabled ? 'Sound is on.' : 'Sound is off.'
  if (english && action.key === 'motion')
    return action.enabled ? 'Animations are on.' : 'I paused the animations.'
  if (action.key === 'audio' || action.key === 'motion')
    return [t(action.key === 'audio' ? 'Voice' : 'Animations'), t(action.enabled ? 'On' : 'Off')].join(' · ')
  if (english && Object.hasOwn(local, action.key)) return local[action.key as keyof typeof local]
  return t('I finished that.')
}

export function statusReply(text: string, last: Message | undefined, t: Translate, lang: number) {
  if (
    !last?.action ||
    last.mine ||
    !/^(?:done|did (?:it work|you (?:finish|do it|send it|post it|share it))|is it (?:done|sent|ready)|what (?:happened|did you do)|हो गया|ho gaya)[?!.।]*$/iu.test(
      text.trim(),
    )
  )
    return ''
  return actionReply(last.action, t, lang)
}
export function showStarters(level: number, turns: number) {
  // Younger children rely on the guided replies as their only chat input.
  return turns === 0 || level < 2
}
