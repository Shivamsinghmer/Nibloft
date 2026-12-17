import type { Task } from '../model'
import { safeNote } from './callNotes.ts'
import { checkIn, words, type Book, type MemoryItem } from './recall.ts'

const day = 86400000
const generic = new Set(
  'task reminder prepare finish start review study practice read work plan time learn learning morning evening tonight week next homework daily class school college project'.split(
    ' ',
  ),
)

// Only match the user's own words. Never infer tasks from a mascot's reply.
function relevant(note: Set<string>, task: Task) {
  const title = [...words(task.name)]
  const shared = title.filter((key) => note.has(key) && /\p{L}/u.test(key))
  return (
    shared.some((key) => !generic.has(key)) &&
    (shared.length >= 2 || (title.length === 1 && shared[0].length >= 5))
  )
}

export function personalCheckIn(
  book: Book,
  tasks: Task[],
  scope: string | undefined,
  now: number,
  focus?: number,
) {
  if (
    !book.prompts ||
    (!focus && book.dismissed && new Date(book.dismissed).toDateString() === new Date(now).toDateString())
  )
    return
  const eligible = tasks.filter(
    (task) => scope && task.plannerScope === scope && !task.daily && safeNote(task.name),
  )
  const fallback: MemoryItem[] = []
  let best: { note: MemoryItem; task: Task } | undefined
  for (const note of book.entries) {
    if ((focus && note.at !== focus) || note.at > now || now - note.at >= 7 * day || !safeNote(note.text))
      continue
    const keys = words(note.text)
    const related = eligible.filter((task) => relevant(keys, task))
    if (!related.length) {
      fallback.push(note)
      continue
    }
    // Skip completed topics, distant deadlines and ambiguous matches.
    const open = related.filter((task) => !task.done)
    if (open.length !== 1) continue
    const task = open[0]
    if (task.due && (task.due < now - day || task.due > now + 2 * day)) continue
    if (!best || (task.due ?? Infinity) < (best.task.due ?? Infinity)) best = { note, task }
  }
  if (best) return best
  const note = !focus && checkIn({ ...book, entries: fallback }, now)
  if (note) return { note, task: undefined }
}
