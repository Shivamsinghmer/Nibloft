import type { Draft } from './connected'
import type { GoogleWork } from './googleWrites'
import { googleBase, validId } from './lookups.ts'
import { formats, matchesPresentation } from './workspace.ts'

type Access = { access: string; signal: AbortSignal; request: typeof fetch }

// A verification failure is ambiguous. Never repeat the original POST or
// search the user's inbox for a similar-looking item.
async function readOne(
  base: string,
  id: string,
  query: string,
  c: Access,
  field: 'id' | 'presentationId' = 'id',
) {
  if (!validId(id) || !c.access || c.signal.aborted) throw Error('unknown')
  const response = await c.request(base + '/' + encodeURIComponent(id) + '?' + query, {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + c.access },
    signal: c.signal,
    redirect: 'error',
  })
  if (!response.ok) throw Error('unknown')
  const data = await response.json()
  if (data[field] !== id || c.signal.aborted) throw Error('unknown')
  return data
}

export async function checkCreated(d: Draft, id: string, c: Access, capture?: (data: unknown) => void) {
  if (d.app === 'tasks') {
    const row = await readOne(googleBase.tasks, id, 'fields=id,title,due,deleted,status,etag', c)
    const ok =
      !row.deleted &&
      row.status === 'needsAction' &&
      row.title === d.text.trim() &&
      (row.due?.slice(0, 10) || '') === d.day
    if (ok) capture?.(row)
    return ok
  }
  if (d.app === 'calendar') {
    const row = await readOne(
      googleBase.calendar,
      id,
      'fields=id,summary,status,start,end,etag,recurringEventId,eventType,organizer(self),attendees(self),attendeesOmitted,locked',
      c,
    )
    const start = +new Date(d.day + 'T' + d.clock)
    const ok =
      row.status === 'confirmed' &&
      row.summary === d.text.trim() &&
      Date.parse(row.start?.dateTime) === start &&
      Date.parse(row.end?.dateTime) === start + d.minutes * 60000
    if (ok) capture?.(row)
    return ok
  }
  return false
}

export async function checkGoogle(
  w: GoogleWork,
  id: string,
  c: Access,
  messageId?: string,
  version?: (s: string) => void,
) {
  if (w.kind === 'create') {
    const data = await readOne(
      'https://www.googleapis.com/drive/v3/files',
      id,
      'fields=id,name,mimeType,trashed,version',
      c,
    )
    if (
      data.trashed !== false ||
      data.name !== w.title ||
      data.mimeType !== (w.format ? formats[w.format].mime : 'text/plain')
    )
      return false
    if (typeof data.version === 'string') version?.(data.version)
    if (w.format !== 'slides') return true
    const deck = await readOne(
      formats.slides.url,
      id,
      'fields=presentationId,slides(pageElements(objectId,shape(text(textElements(textRun(content))))))',
      c,
      'presentationId',
    )
    return matchesPresentation(deck, w.body)
  }
  if (w.kind !== 'mail' && w.kind !== 'reply') return false
  const base = 'https://gmail.googleapis.com/gmail/v1/users/me/'
  if (!w.send) {
    const draft = await readOne(base + 'drafts', id, 'format=minimal&fields=id,message(id,labelIds)', c)
    return (
      !!messageId && draft.message?.id === messageId && draft.message?.labelIds?.includes('DRAFT') === true
    )
  }
  const msg = await readOne(
    base + 'messages',
    id,
    'format=metadata&metadataHeaders=To&fields=id,labelIds,payload(headers)',
    c,
  )
  const to = msg.payload?.headers?.find((h: { name: string }) => h.name.toLowerCase() === 'to')?.value
  return (
    msg.labelIds?.includes('SENT') === true &&
    typeof to === 'string' &&
    to.trim().toLowerCase() === w.to.toLowerCase()
  )
}
