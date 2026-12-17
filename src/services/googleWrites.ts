import {
  decodeWorkspace,
  formatOf,
  validNative,
  workspaceURL,
  writeNative,
  type Format,
  type Preview,
} from './workspace.ts'
import { checkGoogle } from './checkResult.ts'
import { fromByteArray } from 'base64-js'
import type { Account, AppKey, Draft } from './connected'
import type { Entry } from './lookups'
import { permittedText } from './digest.ts'

export type Operation = 'read' | 'mail' | 'reply' | 'create' | 'edit' | 'share'
export type GoogleWork = {
  savedDraft?: { id: string; messageId: string; accountId: string; expires: number }
  kind: Operation
  format?: Format
  preview?: Preview
  focus?: number
  target?: string
  to: string
  title: string
  body: string
  prompt?: string
  send?: boolean
  source?: Entry
  thread?: { id: string; parent: string; references: string; recipient: string; subject: string }
  file?: { before: string; tag: string; shared: boolean }
}
export const freshWork = (kind: Operation): GoogleWork => ({ kind, to: '', title: '', body: '' })
const address =
  /^[a-zA-Z0-9_+%-]+(?:\.[a-zA-Z0-9_+%-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/
const ref = /^<[^\s<>@]+@[^\s<>@]+>$/
const identifier = (s: string) => typeof s === 'string' && /^[\w-]{1,200}$/.test(s)
export const validRecipient = (to: string) => to.length <= 254 && address.test(to)
const oneLine = (s: string) => s === s.trim() && s.length <= 240 && permittedText(s) && !/[^\S ]/u.test(s)
const validBody = (s: string) => s.length <= 8000 && permittedText(s.replace(/\n/g, ' ')) && !/\r/.test(s)
const mail = 'https://gmail.googleapis.com/gmail/v1/users/me/'
const files = 'https://www.googleapis.com/drive/v3/files'
const upload = 'https://www.googleapis.com/upload/drive/v3/files'
const encode = (s: string) => fromByteArray(new TextEncoder().encode(s))

export function googleIntent(q: string): Draft | undefined {
  const line = q.replace(/[?]$/, '')
  const direct =
    /^(?:draft|compose|write|send|prepare|create|save)(?: me)? (?:(?:a|an|new|a new|an? new) )?(?:gmail(?: (?:message|draft|email))?|e-?mail(?: draft)?)\b|^email\s+\S+@/i.test(
      line,
    )
  const reply =
    /^(?:(?:draft|write|send|compose) (?:a )?)?(?:reply|respond)(?: to)?\b.*\b(?:gmail|e-?mails?|inbox)\b|^(?:draft|write|compose) (?:a )?(?:gmail|email) reply\b/i.test(
      line,
    )
  const drive = /\b(?:google drive|drive (?:file|note|document)|(?:in|on) (?:my )?drive)\b/i.test(line)
  if (!direct && !reply && !drive) return
  if (
    !direct &&
    !reply &&
    /^(?:create|add|make|save|write|edit|share|update)\s+(?:(?:a|an|my|the)\s+)?(?:google )?(?:tasks?|calendar|slack)\b/i.test(
      line,
    )
  )
    return
  if (/\b(?:to|on|into|in) (?:my )?(?:slack|google tasks?|google calendar)\b/i.test(line)) return
  const kind: Operation | undefined = reply
    ? 'reply'
    : direct
      ? 'mail'
      : /^(?:make|create|write|save|add)\b/i.test(line)
        ? 'create'
        : /^(?:edit|update|change|rewrite)\b/i.test(line)
          ? 'edit'
          : /^share\b/i.test(line)
            ? 'share'
            : undefined
  if (!kind) return
  const work = freshWork(kind)
  const app = direct || reply ? 'gmail' : 'drive'
  // Split a new email only once. Colons, punctuation and additional uses
  // of "body" or "saying" in the actual message belong to the recipient.
  const divider =
    direct && !reply
      ? /[,;]?\s+(?:and\s+)?(?:saying|that says|with (?:body|text|content)|(?:the )?body)(?:\s*[:,\-]\s*|\s+)/i.exec(
          q,
        )
      : null
  const parts = divider
    ? [q.slice(0, divider.index), q.slice(divider.index + divider[0].length)]
    : line.split(/\s+(?:saying|that says|with (?:body|text|content)|body)\s*[:,-]?\s+|:\s+/i)
  const head = parts.shift()!
  work.body = parts.join(': ').trim()
  let query = ''
  if (direct && !reply) {
    if ((head.match(/@/g) || []).length <= 1)
      work.to = head.match(/(?:^|\s)([^\s,;]+@[^\s,;]+)/)?.[1]?.replace(/[.,]$/, '') || ''
    work.title =
      head.match(/\b(?:subject(?:\s+about)?|about|titled|regarding)(?:\s*:\s*|\s+)(.+)/i)?.[1]?.trim() || ''
    if (!work.body)
      work.prompt = head.match(
        /\b(?:asking|explaining|requesting|telling|reminding|about|to ask|to thank)\b.+$/i,
      )?.[0]
    work.send = /^(send|email)\b/i.test(line)
  } else if (reply) {
    query = head
      .replace(/^.*?\b(?:gmail|e-?mails?|inbox)\b\s*/i, '')
      .replace(/^(?:message|reply)\b\s*/i, '')
      .replace(/^(?:about|with subject)\s+/i, '')
      .replace(/^from\s+/i, 'from:')
  } else {
    const target = head.match(/\s+(?:with|to)\s+(\S+@\S+)$/i)
    if (kind === 'share' && target && (head.match(/@/g) || []).length === 1)
      work.to = target[1].replace(/[.,]$/, '')
    const name = head
      .slice(0, target?.index)
      .replace(/^\S+\s+/, '')
      .replace(/\b(?:in|on|to|from) (?:my )?(?:google )?drive\b/gi, '')
      .replace(/\b(?:google )?drive\b/i, '')
      .trim()
      .replace(/^(?:(?:my|a|the|new|text|file|document|note|called|named|titled)\s+)+/i, '')
      .replace(/^(?:file|document|note)$/i, '')
      .trim()
      .replace(/^["“](.*)["”]$/, '$1')
    if (kind === 'create') {
      work.title = name
      if (!work.body) work.prompt = name
    } else query = name
  }
  return {
    app,
    google: work,
    text: '',
    day: '',
    clock: '',
    minutes: 30,
    ...(kind === 'reply' || kind === 'edit' || kind === 'share'
      ? { lookup: { query: query.slice(0, 160) } }
      : {}),
  }
}

export function validWork(w: GoogleWork, app: AppKey, id: string, now: number) {
  const saved = w.savedDraft
  if (
    saved &&
    (app !== 'gmail' ||
      !w.send ||
      !identifier(saved.id) ||
      !identifier(saved.messageId) ||
      saved.accountId !== id ||
      !(saved.expires > now))
  )
    return false
  const s = w.source
  if (s && (!identifier(s.id) || s.accountId !== id || s.app !== app || !(s.expires > now))) return false
  if (!oneLine(w.title)) return false
  if (app === 'gmail') {
    if (!validBody(w.body) || (!validRecipient(w.to) && (w.to !== '' || w.send || w.kind === 'reply')))
      return false
    if (w.kind === 'mail') return !s && !w.thread
    const t = w.thread
    return !!(
      w.kind === 'reply' &&
      s &&
      t &&
      t.subject === w.title &&
      t.recipient === w.to &&
      identifier(t.id) &&
      ref.test(t.parent) &&
      t.references.endsWith(t.parent) &&
      t.references.length <= 900 &&
      t.references.split(' ').every((x) => ref.test(x))
    )
  }
  if (app !== 'drive' || w.send) return false
  if (w.kind === 'read' || (s && s.format !== w.format)) return false
  if (w.format && w.kind !== 'share')
    return (!s || (!!s.version && s.text === w.title)) && validBody(w.body) && validNative(w)
  if (w.kind === 'create') return !s && validBody(w.body)
  if (!s || !s.version || s.text !== w.title) return false
  if (w.kind === 'share') return validRecipient(w.to)
  return !!(
    w.kind === 'edit' &&
    w.file &&
    (!w.file.tag || /^"[^"\r\n]+"$/.test(w.file.tag)) &&
    validBody(w.body) &&
    w.body !== w.file.before
  )
}

function mime(w: GoogleWork) {
  const t = w.thread
  const fields = ['To: ' + w.to]
  if (!w.to) fields.pop()
  const chunks: string[] = []
  let chunk = ''
  for (const c of w.title) {
    if (encode(chunk + c).length > 60) {
      chunks.push(chunk)
      chunk = ''
    }
    chunk += c
  }
  chunks.push(chunk)
  fields.push('Subject: ' + chunks.map((s) => '=?UTF-8?B?' + encode(s) + '?=').join('\r\n '))
  if (t) fields.push('In-Reply-To: ' + t.parent, 'References: ' + t.references)
  fields.push(
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(w.body.replace(/\n/g, '\r\n'))
      .match(/.{1,76}/g)!
      .join('\r\n'),
  )
  return {
    raw: encode(fields.join('\r\n')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    ...(t ? { threadId: t.id } : {}),
  }
}
function recipient(header: string) {
  const value = header.trim()
  const candidate = value.match(/^[^<>\r\n]*<([^<>\s]+)>$/)?.[1] || value
  if (!validRecipient(candidate)) throw Error('recipient')
  return candidate
}
type Credentials = { access: string; signal: AbortSignal; request: typeof fetch }
async function get(url: string, c: Credentials) {
  if (c.signal.aborted || !c.access) throw Error('cancelled')
  const res = await c.request(url, {
    headers: { Authorization: 'Bearer ' + c.access },
    signal: c.signal,
    redirect: 'error',
  })
  if (!res.ok) throw Error('stale')
  return res
}

async function inspectFile(row: Entry, edit: boolean, c: Credentials, readOnly = false) {
  const res = await get(
    files +
      '/' +
      row.id +
      '?fields=id,name,version,size,trashed,isAppAuthorized,ownedByMe,shared,mimeType,capabilities(canEdit,canShare)',
    c,
  )
  const f = await res.json()
  if (f.id !== row.id || !row.version || f.version !== row.version || f.name !== row.text || f.trashed)
    throw Error('stale')
  const native = formatOf(f.mimeType)
  if (native !== row.format) throw Error('stale')
  if (
    !f.ownedByMe ||
    !f.isAppAuthorized ||
    (!native && f.mimeType?.startsWith('application/vnd.google-apps.')) ||
    (!readOnly && !(edit ? f.capabilities?.canEdit : f.capabilities?.canShare))
  )
    throw Error('unsupported')
  const tag = res.headers.get('etag') || ''
  if (
    (edit || readOnly) &&
    !native &&
    (!['text/plain', 'text/markdown'].includes(f.mimeType) ||
      !(Number(f.size) <= 32000) ||
      (!!tag && !/^"[^"\r\n]+"$/.test(tag)))
  )
    throw Error('unsupported')
  return { tag, shared: !!f.shared, mime: f.mimeType }
}

// Select one immutable message or file version. No mutating request is sent here.
export async function prepareGoogle(
  w: GoogleWork,
  row: Entry,
  account: Account,
  c: Credentials,
): Promise<GoogleWork> {
  if (!account.twoWay || row.accountId !== account.id || !(row.expires > Date.now()) || !identifier(row.id))
    throw Error('stale')
  const { id, accountId, expires, app, version, day, text } = row
  const source = { app, id, accountId, expires, version, day, text, format: row.format, editable: false }
  if (w.kind === 'reply' && app === 'gmail') {
    const h = ['Subject', 'From', 'Reply-To', 'Message-ID', 'References']
      .map((name) => 'metadataHeaders=' + name)
      .join('&')
    const data = await (
      await get(mail + 'messages/' + id + '?format=metadata&' + h + '&fields=id,threadId,payload(headers)', c)
    ).json()
    const header = (name: string): string =>
      data.payload?.headers?.find((v: { name: string }) => v.name.toLowerCase() === name)?.value || ''
    const title = header('subject'),
      parent = header('message-id').trim()
    if (
      data.id !== id ||
      !identifier(data.threadId) ||
      !ref.test(parent) ||
      !oneLine(title) ||
      title !== text
    )
      throw Error('stale')
    const to = recipient(header('reply-to') || header('from'))
    const references = [
      ...header('references')
        .split(/\s+/)
        .filter((s) => ref.test(s))
        .slice(-6),
      parent,
    ].join(' ')
    return {
      ...w,
      source,
      title,
      to,
      thread: { id: data.threadId, recipient: to, subject: title, parent, references },
    }
  }
  if (app !== 'drive' || !['read', 'edit', 'share'].includes(w.kind) || (w.format && w.format !== row.format))
    throw Error('scope')
  const info = await inspectFile(row, w.kind === 'edit', c, w.kind === 'read')
  if (w.kind === 'share') return { ...w, source, title: text, format: row.format }
  if (row.format) {
    const data = await (await get(workspaceURL(row.format, id), c)).json()
    const preview = decodeWorkspace(row.format, id, data, info.shared)
    await inspectFile(row, w.kind === 'edit', c, w.kind === 'read')
    const focus = w.kind === 'edit' && w.target ? preview.blocks.findIndex((b) => b.label === w.target) : -1
    return {
      ...w,
      source,
      title: text,
      format: row.format,
      preview,
      focus,
      body: focus >= 0 && !preview.blocks[focus].locked ? w.body || preview.blocks[focus].text : '',
    }
  }
  const before = await (await get(files + '/' + id + '?alt=media', c)).text()
  if ((await inspectFile(row, w.kind === 'edit', c, w.kind === 'read')).tag !== info.tag) throw Error('stale')
  if (
    before.length > 8000 ||
    before.includes('\uFFFD') ||
    before.includes('\0') ||
    (before && !validBody(before.replace(/\r\n/g, '\n')))
  )
    throw Error('unsupported')
  const original = before.replace(/\r\n/g, '\n')
  return {
    ...w,
    source,
    title: text,
    body: w.body || original,
    file: { tag: info.tag, before: original, shared: info.shared },
  }
}

export async function writeGoogle(
  app: AppKey,
  w: GoogleWork,
  account: Account,
  c: Credentials,
  current: () => Promise<Account | null>,
  created?: (id: string) => void,
  verify = false,
  capture?: (entry: Entry) => void,
): Promise<'unknown' | 'saved' | 'rejected' | 'stale'> {
  let version = ''
  const noteVersion = (v: string) => {
    version = v
  }
  function createdFile(id: string) {
    created?.(id)
    if (verify && version)
      capture?.({
        app: 'drive',
        id,
        accountId: account.id,
        expires: Date.now() + 300000,
        version,
        text: w.title,
        format: w.format,
        day: '',
        editable: false,
      })
  }
  // An edit changes the file version. Keep the next reference only if metadata
  // is still accessible on this account. A missing reference never retries a write.
  async function refreshFile() {
    const source = w.source
    if (!capture || !verify || !source || source.app !== 'drive') return
    try {
      if ((await current())?.id !== account.id) return
      const file = await (
        await get(files + '/' + source.id + '?fields=id,name,version,trashed,mimeType', c)
      ).json()
      if (
        file.id === source.id &&
        file.name === source.text &&
        file.trashed === false &&
        formatOf(file.mimeType) === source.format &&
        typeof file.version === 'string' &&
        file.version &&
        (w.kind !== 'edit' || file.version !== source.version)
      )
        capture({ ...source, version: file.version, expires: Date.now() + 300000 })
    } catch {
      /* The write was already acknowledged. */
    }
  }
  const valid = () => account.twoWay && !!c.access && validWork(w, app, account.id, Date.now())
  if (!valid() || c.signal.aborted) throw Error('review')
  const headers: Record<string, string> = {
    Authorization: 'Bearer ' + c.access,
    'Content-Type': 'application/json',
  }
  if (app === 'drive' && w.format && w.kind !== 'share') {
    if (w.kind === 'edit') {
      const info = await inspectFile(w.source!, true, c)
      if (info.shared !== w.preview?.shared) return 'stale'
    }
    try {
      let nativeId = ''
      const status = await writeNative(
        w,
        async ({ url, body }) => {
          const fresh = await current()
          if (
            c.signal.aborted ||
            !valid() ||
            !fresh?.twoWay ||
            fresh.id !== account.id ||
            fresh.label !== account.label
          )
            throw Error('stale')
          return c.request(url, {
            signal: c.signal,
            redirect: 'error',
            headers,
            method: 'POST',
            body: JSON.stringify(body),
          })
        },
        (id) => {
          nativeId = id
        },
      )
      if (status === 'saved' && w.kind === 'create') {
        if (
          verify &&
          ((await current())?.id !== account.id ||
            !(await checkGoogle(w, nativeId, c, undefined, noteVersion)))
        )
          return 'unknown'
        createdFile(nativeId)
      }
      if (status === 'saved' && w.kind === 'edit') await refreshFile()
      return status
    } catch {
      return 'unknown'
    }
  }
  let url: string,
    body: string,
    method = 'POST'
  if (app === 'gmail') {
    const message = mime(w)
    if (w.savedDraft) {
      const { id, messageId } = w.savedDraft
      const draft = await (
        await get(mail + 'drafts/' + id + '?format=minimal&fields=id,message(id,labelIds)', c)
      ).json()
      if (draft.id !== id || draft.message?.id !== messageId || !draft.message.labelIds?.includes('DRAFT'))
        return 'stale'
      url = mail + 'drafts/send'
      body = JSON.stringify({ id, message })
    } else {
      url = mail + (w.send ? 'messages/send' : 'drafts')
      body = JSON.stringify(w.send ? message : { message })
    }
  } else if (w.kind === 'create') {
    let boundary = 'nibloft_file'
    while (w.body.includes(boundary) || w.title.includes(boundary)) boundary += '_'
    headers['Content-Type'] = 'multipart/related; boundary=' + boundary
    url = upload + '?uploadType=multipart&fields=id'
    body = [
      '--' + boundary,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify({ name: w.title, mimeType: 'text/plain' }),
      '--' + boundary,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      w.body,
      '--' + boundary + '--',
      '',
    ].join('\r\n')
  } else {
    const row = w.source!
    const info = await inspectFile(row, w.kind === 'edit', c)
    if (w.kind === 'edit') {
      if (info.tag !== w.file!.tag || info.shared !== w.file!.shared) return 'stale'
      method = 'PATCH'
      if (info.tag) headers['If-Match'] = info.tag
      headers['Content-Type'] = info.mime + '; charset=UTF-8'
      url = upload + '/' + row.id + '?uploadType=media&fields=id'
      body = w.body
    } else {
      // Never replace an existing permission or make a public link.
      const permissions = files + '/' + row.id + '/permissions'
      const list = await (
        await get(permissions + '?fields=nextPageToken,permissions(emailAddress,role)&pageSize=100', c)
      ).json()
      if (
        list.nextPageToken ||
        !Array.isArray(list.permissions) ||
        list.permissions.some(
          (p: { emailAddress?: string }) => p.emailAddress?.toLowerCase() === w.to.toLowerCase(),
        )
      )
        return 'rejected'
      url = permissions + '?sendNotificationEmail=true&fields=id'
      body = JSON.stringify({ type: 'user', role: 'reader', emailAddress: w.to })
    }
  }
  const fresh = await current()
  if (
    !fresh?.twoWay ||
    fresh.id !== account.id ||
    fresh.label !== account.label ||
    !valid() ||
    c.signal.aborted
  )
    throw Error('stale')
  // Never retry an ambiguous send, create or permission change.
  try {
    const res = await c.request(url, { method, body, headers, signal: c.signal, redirect: 'error' })
    if (res.status === 412 || res.status === 409) return 'stale'
    if (!res.ok) return res.status >= 500 ? 'unknown' : 'rejected'
    const result = await res.json()
    if (
      verify &&
      (app === 'gmail' || w.kind === 'create') &&
      ((await current())?.id !== account.id ||
        !(await checkGoogle(w, result.id, c, result.message?.id, noteVersion)))
    )
      return 'unknown'
    if (
      verify &&
      capture &&
      app === 'gmail' &&
      !w.send &&
      identifier(result.id) &&
      identifier(result.message?.id)
    ) {
      const expires = Math.min(Date.now() + 300000, w.source?.expires ?? Infinity)
      const savedDraft = { id: result.id, messageId: result.message.id, accountId: account.id, expires }
      capture({
        app,
        id: result.id,
        accountId: account.id,
        expires,
        version: result.message.id,
        text: w.title,
        day: '',
        editable: false,
        savedMail: {
          kind: w.kind,
          to: w.to,
          title: w.title,
          body: w.body,
          source: w.source,
          thread: w.thread,
          send: true,
          savedDraft,
        },
      })
    }
    if (app === 'drive' && w.kind === 'create') {
      if (!identifier(result.id)) return 'unknown'
      createdFile(result.id)
    }
    if (!result.id || (method === 'PATCH' && result.id !== w.source?.id)) return 'unknown'
    if (app === 'drive' && w.kind !== 'create') await refreshFile()
    return 'saved'
  } catch {
    return 'unknown'
  }
}
