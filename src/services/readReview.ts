import type { ReadRequest } from './sessionReads'
import { sessionReadCopy } from './sessionReadCopy.ts'
import { apps } from './connected.ts'
import { Alert, type Detail } from './dialogs.ts'

// Group only services that actually share a displayed Google account. The
// underlying grant is still pinned to the individual connection IDs.
export function reviewRead(
  access: ReadRequest,
  lang: number,
  inCall: boolean,
  t: (key: string) => string,
  summary: string,
  read: (grant: boolean) => void,
  cancel: () => void,
  review?: import('./agentProgress').AgentReview,
) {
  if (access.permitted) return read(false)
  const copy = sessionReadCopy(lang, inCall)
  const details: Detail[] = []
  const google = new Map<string, string[]>()
  for (const { app, label, channel } of access.scopes) {
    if (app === 'slack') {
      details.push({
        icon: 'chat',
        active: true,
        label: 'Slack',
        value: channel && !label.includes(channel) ? label + ' · ' + channel : label,
      })
    } else {
      const names = google.get(label) ?? []
      names.push(apps[app].replace('Google ', ''))
      if (app === 'drive') names.push('Docs', 'Sheets', 'Slides')
      google.set(label, names)
    }
  }
  for (const [label, names] of google) {
    details.unshift({ icon: 'cloud', active: true, label: 'Google · ' + label, value: names.join(' · ') })
  }
  Alert.alert(
    t('Read only'),
    [summary, copy.info].join('\n\n'),
    [
      { text: copy.allow, onPress: () => read(true) },
      { text: copy.once, onPress: () => read(false) },
      { text: t('Cancel'), style: 'cancel', onPress: cancel },
    ],
    details,
    undefined,
    review ?? { kind: 'read', index: 0, steps: [] },
  )
}
