import { formats, formatOf, formatKeys } from './workspace.ts'
import { toByteArray } from 'base64-js'
import { localTime } from './actions.ts'
import type { AppKey, Draft } from './connected'
import type { Entry, Lookup } from './lookups'
import { containsSecret } from '../../supabase/functions/_shared/guardrails.ts'

export const searchApp = (app: AppKey): app is 'gmail' | 'drive' => app === 'gmail' || app === 'drive'
const gmail = 'https://gmail.googleapis.com/gmail/v1/users/me/messages'
const drive = 'https://www.googleapis.com/drive/v3/files'
const idOK = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(id)
const controls = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u
const clean = (s: unknown, max = 240) =>
  typeof s === 'string' && !controls.test(s) && !containsSecret(s) ? s.trim().slice(0, max) : ''
export function validSearch(value = '') {
  return typeof value === 'string' && value.length <= 160 && !controls.test(value) && !containsSecret(value)
}
export function driveLink(id: string) {
  if (!idOK(id)) throw Error('file')
  return 'https://drive.google.com/open?id=' + id
}
export function googleSearch(q: string): Draft | undefined {
  const command =
    /^(?:(?:find|look for|show|check|search|read|list|open|connect|link|what(?:'s| is) in|do i have|give me|get|pull up)\b\s*(?:me )?|(?:my )?(?=gmail\b|google drive\b|inbox\b|emails?\b))/i.exec(
      q,
    )
  if (!command) return
  const text = q
    .slice(command[0].length)
    .replace(/[?!.]+$/, '')
    .trim()
  const isDrive = /\b(?:drive|files?|documents?|pdfs?)\b/i.test(text)
  const isMail = /\b(?:gmail|e-?mails?|inbox)\b/i.test(text)
  if (!isDrive && !isMail) return
  const app =
    isDrive && (!isMail || /\b(?:in|on) (?:my )?(?:google )?drive\b/i.test(text)) ? 'drive' : 'gmail'
  const unread = app === 'gmail' && /(?:^|\s)unread(?:\s|$)/i.test(text)
  const literal = text.match(/^(?:my )?(?:gmail|(?:google )?drive) for (.+)$/i)?.[1]
  let query = text
    .replace(/\b(?:in|on|of|from) (?:my )?(?:google drive|drive|gmail|inbox)\b/gi, ' ')
    .replace(
      /(?:^|\s)(?:google drive|gmail|inbox|e-?mails?|files?|documents?|unread|messages?|latest|recent|newest)(?=\s|$)/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /^(?:(?:for|my|me|the|any|a|an|named|called|about|related to|containing|with|titled|in|on|all|last|drive)\s+)+/i,
      '',
    )
    .replace(/^(?:my|me|the|any|a|an|all|drive|in|for)$/i, '')
    .trim()
  if (app === 'gmail')
    query = query.replace(/^from\s+([^\s]+)$/i, 'from:$1').replace(/^today$/i, 'newer_than:1d')
  if (unread) query = ('is:unread ' + query).trim()
  if (literal && (!unread || /[:@]/.test(literal))) query = literal
  if (app === 'drive') query = query.replace(/^["“](.*)["”]$/, '$1')
  return { app, text: '', clock: '', day: '', minutes: 30, lookup: { query: query.slice(0, 160) } }
}

// Keep the source phrase editable, and leave the destination out of Google's query.
export function sourceLookup(q: string): Lookup {
  const source = q
    .replace(/^(?:turn|convert|share|send|post|schedule|copy|add|create|put|save|make|plan)\s+/i, '')
    .replace(/^.*?\bfrom\s+(?=(?:an? |my |the )?(?:gmail|email|drive|google drive|file)\b)/i, '')
    .replace(/\s+(?:into|to|in|on|as)\s+(?:(?:an?|my|the) )?(?:google )?(?:slack|calendar|tasks?)\b.*$/i, '')
  return googleSearch('find ' + source)?.lookup || {}
}
type Part = {
  mimeType?: string
  filename?: string
  body?: { data?: string; attachmentId?: string }
  parts?: Part[]
}
function messageText(payload: Part, snippet: string) {
  // Treat mail as untrusted text. No WebView, remote images, attachments or link following.
  const parts: Part[] = []
  function visit(part: Part, depth: number) {
    if (!part || depth > 8 || parts.length >= 64 || part.filename || part.body?.attachmentId) return
    if (part.mimeType?.startsWith('multipart/') && Array.isArray(part.parts)) {
      for (const child of part.parts.slice(0, 64)) visit(child, depth + 1)
    } else if (part.body?.data) parts.push(part)
  }
  visit(payload, 0)
  const part = parts.find((p) => p.mimeType === 'text/plain') ?? parts.find((p) => p.mimeType === 'text/html')
  let value = snippet
  if (part?.body?.data) {
    const encoded = part.body.data.slice(0, 160000)
    if (!/^[\w-]+={0,2}$/.test(encoded)) throw Error('message')
    const bytes = toByteArray(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '='))
    value = new TextDecoder().decode(bytes)
    if (part.mimeType === 'text/html')
      value = value
        .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]{0,4096}>/g, ' ')
        .replace(
          /&(?:amp|nbsp|lt|gt|quot|#39);/gi,
          (v) =>
            ({ '&amp;': '&', '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[
              v.toLowerCase()
            ] || ' ',
        )
  }
  const body = value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
  if (!body || containsSecret(body)) return ''
  return body.length > 6000 ? body.slice(0, 5999) + '…' : body
}

export async function googleRead(
  app: 'gmail' | 'drive',
  lookup: Lookup,
  accountId: string,
  access: string,
  signal: AbortSignal,
  request: typeof fetch,
  partial?: () => void,
): Promise<Entry[]> {
  const { query = '', message } = lookup
  if (!validSearch(query) || !access || signal.aborted) throw Error('search')
  const base = { app, editable: false, version: '', accountId, expires: Date.now() + 300000 }
  const get = async (url: string) => {
    if (signal.aborted) throw Error('cancelled')
    const res = await request(url, {
      signal,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + access },
    })
    if (!res.ok) throw Error('connection')
    return res.json()
  }
  const stamp = (ms: number) => {
    const when = Number.isFinite(ms) ? localTime(new Date(ms)) : ''
    return { day: when.slice(0, 10), clock: when.slice(11) }
  }
  if (app === 'drive') {
    if (message) throw Error('scope')
    const literal = query.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const format = lookup.format
    if (format && !formatKeys.includes(format)) throw Error('scope')
    const filter =
      'trashed = false' +
      (format ? " and mimeType = '" + formats[format].mime + "'" : '') +
      (literal ? " and name contains '" + literal + "'" : '')
    const data = await get(
      drive +
        '?spaces=drive&pageSize=15&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=modifiedTime%20desc&fields=nextPageToken,incompleteSearch,files(id,name,modifiedTime,mimeType,version,ownedByMe,isAppAuthorized,capabilities(canShare,canEdit))&q=' +
        encodeURIComponent(filter),
    )
    if (data.nextPageToken || data.incompleteSearch) partial?.()
    const out: Entry[] = []
    for (const file of (data.files ?? []).slice(0, 15)) {
      const text = clean(file?.name)
      if (!idOK(file?.id) || !text) continue
      const native = formatOf(file.mimeType)
      if (format && native !== format) continue
      out.push({
        ...base,
        format: native,
        canReadNative: !!(native && file.isAppAuthorized && file.ownedByMe),
        ...stamp(Date.parse(file.modifiedTime)),
        id: file.id,
        version: typeof file.version === 'string' ? file.version : '',
        canEditText: !!(
          file.isAppAuthorized &&
          file.ownedByMe &&
          file.capabilities?.canEdit &&
          (native || ['text/plain', 'text/markdown'].includes(file.mimeType))
        ),
        canInvite: !!(
          file.isAppAuthorized &&
          file.ownedByMe &&
          file.capabilities?.canShare &&
          (native || !file.mimeType?.startsWith('application/vnd.google-apps.'))
        ),
        text,
        kind: clean(file.mimeType, 100).split('/').pop()?.replace('vnd.google-apps.', ''),
      })
    }
    return out
  }
  const load = async (id: string, full: boolean) => {
    if (!idOK(id)) throw Error('message')
    const params = full
      ? 'format=full&fields=id,internalDate,snippet,payload'
      : 'format=metadata&metadataHeaders=Subject&metadataHeaders=From&fields=id,internalDate,payload(headers)'
    const data = await get(gmail + '/' + id + '?' + params)
    if (data.id !== id) throw Error('changed')
    const header = (name: string) =>
      clean(data.payload?.headers?.find((h: { name: string }) => h.name?.toLowerCase() === name)?.value)
    const text = header('subject')
    return {
      ...base,
      id,
      text,
      sender: header('from'),
      ...stamp(Number(data.internalDate)),
      ...(full ? { body: messageText(data.payload, data.snippet || '') } : {}),
    }
  }
  if (message) {
    if (query || message.accountId !== accountId || message.expires <= Date.now() || message.app !== 'gmail')
      throw Error('stale')
    return [await load(message.id, true)]
  }
  const result = await get(
    gmail +
      '?maxResults=5&fields=messages(id),nextPageToken,resultSizeEstimate&q=' +
      encodeURIComponent(query.trim() || 'in:inbox'),
  )
  if (result.nextPageToken) partial?.()
  const messages: { id: string }[] = result.messages ?? []
  return Promise.all(messages.slice(0, 5).map((row) => load(row.id, false)))
}
