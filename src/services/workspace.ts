import type { Draft } from './connected'
import type { GoogleWork } from './googleWrites'
import { containsSecret } from '../../supabase/functions/_shared/guardrails.ts'

export const formats = {
  docs: {
    name: 'Google Docs',
    mime: 'application/vnd.google-apps.document',
    url: 'https://docs.googleapis.com/v1/documents',
  },
  sheets: {
    name: 'Google Sheets',
    mime: 'application/vnd.google-apps.spreadsheet',
    url: 'https://sheets.googleapis.com/v4/spreadsheets',
  },
  slides: {
    name: 'Google Slides',
    mime: 'application/vnd.google-apps.presentation',
    url: 'https://slides.googleapis.com/v1/presentations',
  },
}
export type Format = keyof typeof formats
export const formatKeys = Object.keys(formats) as Format[]
export const formatOf = (mime: string) => formatKeys.find((k) => formats[k].mime === mime)
export type Block = {
  label: string
  text: string
  locked?: boolean
  start?: number
  objectId?: string
  row?: number
  col?: number
  add?: boolean
}
export type Preview = {
  blocks: Block[]
  revision?: string
  sheetId?: number
  shared: boolean
  limited?: boolean
}

export function workspaceIntent(q: string): Draft | undefined {
  const action = q
    .match(
      /^(create|draft|make|write|start|open|find|show|list|search|read|edit|change|update|add|append|share|connect)\b/i,
    )?.[1]
    .toLowerCase()
  if (!action) return
  const match = q.match(
    /\b(?:google (?:docs?|sheets?|slides?)(?: (?:document|spreadsheet|presentation|deck))?|spreadsheets?|slide decks?|presentations?|docs?|sheets?|slides?)\b/i,
  )
  if (
    !match ||
    /\b(?:gmail|slack|e-?mails?|inbox|tasks?|calendar|events?|reminders?|(?:drive )?files?|drive document)\b/i.test(
      q.slice(0, match.index),
    )
  )
    return
  const format: Format = /sheet/i.test(match[0])
    ? 'sheets'
    : /slide|presentation/i.test(match[0])
      ? 'slides'
      : 'docs'
  const kind = /^(create|draft|make|write|start)$/.test(action)
    ? 'create'
    : action === 'share'
      ? 'share'
      : /^(edit|update|change|append|add)$/.test(action)
        ? 'edit'
        : 'read'
  let name = q
    .replace(/^\w+\s*/, '')
    .replace(match[0], ' ')
    .trim()
  const recipient = name.match(/\s+(?:with|to)\s+([^\s,;]+@[^\s,;]+)$/i)
  const to =
    kind === 'share' && recipient && (name.match(/@/g) || []).length === 1
      ? recipient[1].replace(/[.,]$/, '')
      : ''
  if (to) name = name.slice(0, recipient?.index)
  const target =
    kind !== 'edit'
      ? undefined
      : format === 'sheets'
        ? name.match(/\b(?:cell\s+)?([A-H](?:20|1\d|[1-9]))\b\s*(?:to\s+|=\s*)(.+)$/i)
        : format === 'docs'
          ? name.match(/\bparagraph\s+([1-9]\d{0,2})\s+(?:to|with)\s+(.+)$/i)
          : name.match(/\bslide\s+([1-9]\d{0,2})\s+title\s+(?:to|with)\s+(.+)$/i)
  let body = ''
  if (target) {
    body = target[2]
    name = name.slice(0, target.index)
  }
  const split =
    kind === 'create' || action === 'append'
      ? name.match(/(?:^|\s+)(?:with (?:the )?(?:text|content|rows|slides)|saying|containing)\s+|:\s+/i)
      : undefined
  if (split) {
    body = name.slice(split.index! + split[0].length).trim()
    if (format === 'sheets')
      body = body.replace(/[,.;]?\s+(?:next|new) row[,.:]?\s+/gi, '\n').replace(/\s+comma\s+/gi, ',')
    if (format === 'slides') body = body.replace(/[,.;]?\s+(?:next|new) slide[,.:]?\s+/gi, '\n\n')
    if (format !== 'sheets') body = body.replace(/[,.;]?\s+new line[,.:]?\s+/gi, '\n')
    name = name.slice(0, split.index)
  }
  name = name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(
      /^(?:(?:a|an|the|my|new|me|called|named|titled|for|all|recent|latest|in|on|to|about)\b\s*)+/i,
      '',
    )
    .replace(/\s+(?:in|on|to|for)$/i, '')
    .replace(/[?!]$/, '')
    .trim()
    .replace(/^["“](.*)["”]$/, '$1')
  const google: GoogleWork = {
    kind,
    format,
    to,
    title: kind === 'create' ? name : '',
    body,
    target:
      action === 'append' && format !== 'sheets'
        ? '+'
        : !target
          ? undefined
          : format === 'docs'
            ? '¶ ' + target[1]
            : format === 'slides'
              ? target[1] + ' · 1'
              : target[1].toUpperCase(),
    prompt: kind === 'create' && !body ? name : undefined,
  }
  return {
    app: 'drive',
    text: '',
    day: '',
    clock: '',
    minutes: 30,
    google,
    ...(kind === 'create' ? {} : { lookup: { format, query: name.slice(0, 160) } }),
  }
}

const checkId = (s: string) => typeof s === 'string' && /^[\w-]{1,200}$/.test(s)
const clean = (s: string) =>
  !containsSecret(s) && !/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(s)
type Cell = {
  userEnteredValue?: {
    formulaValue?: string
    stringValue?: string
    numberValue?: number
    boolValue?: boolean
  }
  formattedValue?: string
}
type Part = { textRun?: { content?: string }; autoText?: unknown }
type Shape = { objectId: string; shape?: { text?: { textElements?: Part[] } } }
type Paragraph = { startIndex: number; endIndex: number; paragraph?: { elements?: Part[] } }
type Result = {
  documentId?: string
  spreadsheetId?: string
  presentationId?: string
  revisionId?: string
  body?: { content: Paragraph[] }
  slides?: { pageElements?: Shape[] }[]
  sheets?: {
    properties: { title: string; sheetId?: number }
    data?: { rowData?: { values?: Cell[] }[] }[]
    merges?: {
      startRowIndex?: number
      endRowIndex?: number
      startColumnIndex?: number
      endColumnIndex?: number
    }[]
  }[]
}
const valueOf = (p: Part) => p.textRun?.content || ''
const cellName = (row: number, col: number) => String.fromCharCode(65 + col) + (row + 1)
const letters = /^[A-H](?:20|1\d|[1-9])$/

// Only plain text and bounded cells leave this parser. Never execute instructions in a file.
export function decodeWorkspace(format: Format, id: string, data: Result, shared: boolean): Preview {
  const blocks: Block[] = []
  const snapshot: Preview = { blocks, shared }
  let remaining = 32000
  function push(b: Block) {
    if (remaining <= 0 || blocks.length >= 200) {
      snapshot.limited = true
      return
    }
    if (!clean(b.text)) {
      snapshot.limited = true
      return
    }
    const limit = Math.min(remaining, 4000)
    if (b.text.length > limit) {
      b.locked = true
      b.text = b.text.slice(0, limit) + '…'
      snapshot.limited = true
    }
    remaining -= b.text.length
    blocks.push(b)
  }
  if (format === 'sheets') {
    const sheet = data.sheets?.[0]
    if (data.spreadsheetId !== id || !sheet || data.sheets?.length !== 1 || !sheet.properties)
      throw Error('stale')
    snapshot.sheetId = sheet.properties.sheetId ?? 0
    const rows = sheet.data?.[0]?.rowData ?? []
    for (let row = 0; row < 20; row++)
      for (let col = 0; col < 8; col++) {
        const cell = rows[row]?.values?.[col],
          v = cell?.userEnteredValue
        const text = String(cell?.formattedValue ?? v?.stringValue ?? v?.numberValue ?? v?.boolValue ?? '')
        push({
          row,
          col,
          label: cellName(row, col),
          text,
          locked: !!(
            v?.formulaValue ||
            sheet.merges?.some(
              (m) =>
                row >= (m.startRowIndex ?? 0) &&
                row < (m.endRowIndex ?? 20) &&
                col >= (m.startColumnIndex ?? 0) &&
                col < (m.endColumnIndex ?? 8),
            ) ||
            (!v && text)
          ),
        })
      }
    return snapshot
  }
  snapshot.revision = data.revisionId
  if (format === 'docs') {
    if (data.documentId !== id || !data.body?.content) throw Error('stale')
    for (const item of data.body.content) {
      const els = item.paragraph?.elements
      if (!els) {
        if (item.startIndex) snapshot.limited = true
        continue
      }
      const text = els.map(valueOf).join('').replace(/\n$/, '')
      if (!text) continue
      const locked =
        !data.revisionId ||
        !Number.isInteger(item.startIndex) ||
        item.endIndex - item.startIndex !== text.length + 1 ||
        els.some((p) => !p.textRun)
      push({ label: '¶ ' + (blocks.length + 1), text, start: item.startIndex, locked })
    }
  } else {
    if (data.presentationId !== id) throw Error('stale')
    for (const [slide, page] of (data.slides || []).entries()) {
      for (const [index, shape] of (page.pageElements || []).entries()) {
        const parts = shape.shape?.text?.textElements
        if (!parts) {
          snapshot.limited = true
          continue
        }
        const text = parts.map(valueOf).join('').replace(/\n$/, '')
        if (!text) continue
        push({
          label: slide + 1 + ' · ' + (index + 1),
          text,
          objectId: shape.objectId,
          locked: !data.revisionId || parts.some((p) => p.autoText !== undefined),
        })
      }
    }
  }
  if (snapshot.revision) blocks.push({ label: '+', text: '', add: true })
  return snapshot
}
export function workspaceURL(format: Format, id: string) {
  if (!checkId(id)) throw Error('stale')
  const query =
    format === 'docs'
      ? 'fields=documentId,revisionId,body(content(startIndex,endIndex,paragraph(elements(textRun(content)))))'
      : format === 'sheets'
        ? 'ranges=A1:H20&includeGridData=true&fields=spreadsheetId,sheets(properties(sheetId,title),merges,data(rowData(values(formattedValue,userEnteredValue))))'
        : 'fields=presentationId,revisionId,slides(pageElements(objectId,shape(text(textElements(textRun(content),autoText)))))'
  return formats[format].url + '/' + id + '?' + query
}
export function parseGrid(body: string) {
  return body
    .replace(/^\n+|\n+$/g, '')
    .split('\n')
    .map((row) => row.split(row.includes('\t') ? '\t' : ',').map((v) => v.trim()))
}
export function parseSlides(body: string) {
  return body
    .trim()
    .split(/\n\s*\n/)
    .map((s) => s.trim().split('\n'))
}
// Check the exact page order and approved text, independent of formatting runs.
export function matchesPresentation(data: Result, body: string) {
  const slides = parseSlides(body)
  if (data.slides?.length !== slides.length) return false
  return slides.every(([title, ...lines], i) => {
    const shapes = data.slides![i].pageElements || []
    const expected = [title, lines.join('\n')].filter(Boolean)
    return (
      shapes.length === expected.length &&
      expected.every((s, j) => {
        const shape = shapes.find((p) => p.objectId === 'nb_new_' + i + '_' + j)
        return (
          shape?.shape?.text?.textElements
            ?.map((p) => p.textRun?.content || '')
            .join('')
            .trim() === s.trim()
        )
      })
    )
  })
}
export function selectedPart(work: GoogleWork) {
  return work.preview?.blocks[work.focus ?? -1]
}
export function validNative(work: GoogleWork) {
  if (!work.format || !formatKeys.includes(work.format) || !work.body.trim() || !clean(work.body))
    return false
  if (work.kind === 'create') {
    if (work.source || work.preview) return false
    if (work.format === 'sheets') {
      const rows = parseGrid(work.body)
      return rows.length <= 20 && rows.every((row) => row.length <= 8 && row.every((c) => c.length <= 500))
    }
    if (work.format === 'slides') {
      const slides = parseSlides(work.body)
      return (
        slides.length <= 12 &&
        slides.every(([title, ...body]) => title.length <= 110 && body.join('\n').length <= 600)
      )
    }
    return true
  }
  const block = selectedPart(work)
  if (
    work.kind !== 'edit' ||
    work.source?.format !== work.format ||
    !block ||
    block.locked ||
    block.text === work.body
  )
    return false
  if (work.format === 'sheets')
    return (
      letters.test(block.label) &&
      Number.isInteger(work.preview?.sheetId) &&
      work.body.length <= 500 &&
      !/[\n\t]/.test(work.body)
    )
  if (!work.preview?.revision) return false
  if (work.format === 'docs') return block.add || !!(block.start && block.start >= 1)
  return block.add
    ? parseSlides(work.body).length === 1 &&
        parseSlides(work.body)[0][0].length <= 110 &&
        work.body.length <= 600
    : !!block.objectId && work.body.length <= 600
}

const typedValue = (s: string) =>
  /^-?(?:0|[1-9]\d{0,10})(?:\.\d{1,5})?$/.test(s) ? { numberValue: Number(s) } : { stringValue: s }
function makeSlides(text: string, seed: string) {
  const requests: object[] = []
  for (const [i, [heading, ...body]] of parseSlides(text).entries()) {
    const page = 'nb_' + seed + '_' + i
    requests.push({ createSlide: { objectId: page, slideLayoutReference: { predefinedLayout: 'BLANK' } } })
    for (const [j, s] of [heading, body.join('\n')].entries()) {
      if (!s) continue
      const objectId = page + '_' + j
      requests.push(
        {
          createShape: {
            objectId,
            shapeType: 'TEXT_BOX',
            elementProperties: {
              pageObjectId: page,
              size: {
                width: { magnitude: 640, unit: 'PT' },
                height: { magnitude: j ? 245 : 94, unit: 'PT' },
              },
              transform: { scaleX: 1, scaleY: 1, translateX: 40, translateY: j ? 127 : 25, unit: 'PT' },
            },
          },
        },
        { insertText: { objectId, insertionIndex: 0, text: s } },
        {
          updateTextStyle: {
            objectId,
            textRange: { type: 'ALL' },
            style: {
              bold: !j,
              fontSize: { magnitude: j ? (s.length > 360 ? 15 : 19) : s.length > 48 ? 22 : 30, unit: 'PT' },
              foregroundColor: {
                opaqueColor: {
                  rgbColor: j
                    ? { red: 0.16, green: 0.16, blue: 0.26 }
                    : { red: 0.32, green: 0.17, blue: 0.68 },
                },
              },
            },
            fields: 'bold,fontSize,foregroundColor',
          },
        },
      )
    }
  }
  return requests
}

export type NativeRequest = { url: string; body: object }
export function nativeEdit(w: GoogleWork): NativeRequest {
  const part = selectedPart(w)
  if (!part || !w.source || !checkId(w.source.id) || !validNative(w)) throw Error('review')
  const format = w.format!,
    preview = w.preview!
  const requests: object[] = []
  if (format === 'sheets') {
    if (part.row === undefined || part.col === undefined || part.label !== cellName(part.row, part.col))
      throw Error('cell')
    requests.push({
      updateCells: {
        start: { sheetId: preview.sheetId, rowIndex: part.row, columnIndex: part.col },
        rows: [{ values: [{ userEnteredValue: typedValue(w.body) }] }],
        fields: 'userEnteredValue',
      },
    })
  } else if (format === 'docs') {
    if (part.add) requests.push({ insertText: { endOfSegmentLocation: {}, text: '\n' + w.body } })
    else
      requests.push(
        {
          deleteContentRange: { range: { startIndex: part.start, endIndex: part.start! + part.text.length } },
        },
        { insertText: { location: { index: part.start }, text: w.body } },
      )
  } else if (part.add) requests.push(...makeSlides(w.body, String(Date.now())))
  else
    requests.push(
      { deleteText: { objectId: part.objectId, textRange: { type: 'ALL' } } },
      { insertText: { objectId: part.objectId, insertionIndex: 0, text: w.body } },
    )
  return {
    url: formats[format].url + '/' + w.source.id + ':batchUpdate',
    body: {
      requests,
      ...(format === 'sheets' ? {} : { writeControl: { requiredRevisionId: preview.revision } }),
    },
  }
}

export async function writeNative(
  w: GoogleWork,
  post: (req: NativeRequest) => Promise<Response>,
  created?: (id: string) => void,
) {
  if (!validNative(w)) throw Error('review')
  const format = w.format!
  if (w.kind === 'edit') {
    const result = await post(nativeEdit(w))
    if ([400, 409, 412].includes(result.status)) return 'stale' as const
    if (!result.ok) return result.status >= 500 ? ('unknown' as const) : ('rejected' as const)
    const out = await result.json()
    return (out.documentId || out.presentationId || out.spreadsheetId) === w.source?.id
      ? ('saved' as const)
      : ('unknown' as const)
  }
  const body =
    format === 'sheets'
      ? {
          properties: { title: w.title },
          sheets: [
            {
              properties: { title: 'Sheet1' },
              data: [
                {
                  rowData: parseGrid(w.body).map((row, i) => ({
                    values: row.map((c) => ({
                      userEnteredValue: typedValue(c),
                      ...(i === 0
                        ? {
                            userEnteredFormat: {
                              textFormat: { bold: true },
                              backgroundColor: { red: 0.91, green: 0.88, blue: 1 },
                            },
                          }
                        : {}),
                    })),
                  })),
                },
              ],
            },
          ],
        }
      : { title: w.title }
  const result = await post({ url: formats[format].url, body })
  if (!result.ok) return result.status >= 500 ? ('unknown' as const) : ('rejected' as const)
  const out = await result.json()
  const id = format === 'sheets' ? out.spreadsheetId : format === 'docs' ? out.documentId : out.presentationId
  if (!checkId(id)) return 'unknown' as const
  if (format === 'sheets') {
    created?.(id)
    return 'saved' as const
  }
  // Docs and Slides create blank files. Only populate the returned ID from this same approval.
  const requests =
    format === 'docs' ? [{ insertText: { location: { index: 1 }, text: w.body } }] : makeSlides(w.body, 'new')
  // A new presentation may include a title page with two empty placeholders.
  // Remove only that untouched page in the same revision-locked batch, after
  // adding the approved pages. Never apply this to an existing presentation.
  if (format === 'slides' && out.revisionId && out.slides?.length === 1) {
    const first = out.slides[0]
    const empty =
      first.pageElements?.every(
        (p: Shape) =>
          p.shape && !p.shape.text?.textElements?.some((e) => e.autoText || e.textRun?.content?.trim()),
      ) ?? true
    if (empty && checkId(first.objectId)) requests.push({ deleteObject: { objectId: first.objectId } })
  }
  const fill = await post({
    url: formats[format].url + '/' + id + ':batchUpdate',
    body: { requests, ...(out.revisionId ? { writeControl: { requiredRevisionId: out.revisionId } } : {}) },
  })
  if (!fill.ok) return 'unknown' as const
  const saved = await fill.json()
  if ((format === 'docs' ? saved.documentId : saved.presentationId) !== id) return 'unknown' as const
  created?.(id)
  return 'saved' as const
}
