'use strict'
const { invalidTask, unsafeReply } = require('../supabase/functions/_shared/guardrails.ts')
// Tools describe proposed actions. Only the phone can read its planner,
// request permission or schedule a notification after review.
const tool = (name, description, properties, required) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
  },
})
const title = { type: 'string', description: 'A short task in the selected language, up to 110 characters.' }
const when = {
  type: 'string',
  description:
    'Use none for an unscheduled task. For a requested reminder use local YYYY-MM-DDTHH:mm, in N for N minutes from proposal, or daily HH:mm for an explicitly daily reminder. Use 24-hour time.',
}
const tools = [
  tool(
    'propose_plan',
    'When asked to make a plan, add tasks or set reminders, draft 1 to 6 concrete tasks for the student. Use multiple actionable steps for a broad goal. No actions will run until reviewed.',
    {
      intro: {
        type: 'string',
        description:
          'One short line introducing this proposal in the user language. No claims of completion.',
      },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: { title, when },
          required: ['title', 'when'],
          additionalProperties: false,
        },
      },
    },
    ['intro', 'steps'],
  ),
  tool(
    'show_day',
    'Show the current task list on the phone when the user wants to review progress or see what is next. No data will be returned to you.',
    {},
    [],
  ),
  tool(
    'open_activity',
    'Offer an activity when explicitly requested.',
    { activity: { type: 'string', enum: ['game', 'study', 'moods', 'memory'] } },
    ['activity'],
  ),
]
function proposal(message) {
  if (!Array.isArray(message?.tool_calls)) throw Error('Invalid action list')
  const call = message?.tool_calls?.[0]
  if (!call) return null
  if (message.tool_calls.length !== 1 || call.type !== 'function') throw Error('Unsupported action')
  const { name, arguments: args } = call.function
  const data = typeof args === 'string' ? JSON.parse(args) : args
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid action')
  const fields = name === 'show_day' ? [] : name === 'open_activity' ? ['activity'] : ['intro', 'steps']
  if (Object.keys(data).some((key) => !fields.includes(key))) throw Error('Unexpected action field')
  if (
    data.intro !== undefined &&
    (typeof data.intro !== 'string' || data.intro.length > 240 || unsafeReply(data.intro))
  )
    throw Error('Invalid introduction')
  if (name === 'show_day') return { action: { type: 'day' } }
  if (name === 'open_activity' && ['game', 'study', 'moods', 'memory'].includes(data.activity))
    return { action: { type: data.activity } }
  if (name !== 'propose_plan' || !Array.isArray(data.steps) || !data.steps.length || data.steps.length > 6)
    throw Error('Invalid plan')
  const steps = data.steps.map((item) => {
    if (!item || typeof item !== 'object' || Object.keys(item).some((k) => k !== 'title' && k !== 'when'))
      throw Error('Invalid step')
    const { title, when = 'none' } = item
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 110 ||
      invalidTask(title) ||
      typeof when !== 'string' ||
      !/^(none|in [1-9]\d{0,4}|(?:daily |\d{4}-\d\d-\d\dT)(?:[01]\d|2[0-3]):[0-5]\d)$/.test(when)
    )
      throw Error('Invalid step')
    return { title: title.trim(), when }
  })
  return {
    reply: typeof data.intro === 'string' ? data.intro.trim().slice(0, 240) : '',
    action: { type: 'plan', steps },
  }
}
module.exports = { tools, proposal }
