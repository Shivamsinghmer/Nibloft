const { createHash } = require('node:crypto')
const {
  containsSecret,
  unsafeInstruction,
  urgent,
  underageDisclosure,
} = require('../supabase/functions/_shared/guardrails.ts')
const scopes = 'incoming-webhook,channels:history,chat:write'
const timestamp = (value) => typeof value === 'string' && /^\d{10,12}\.\d{6}$/.test(value)
function grant(data) {
  const allowed = new Set(data.scope?.split(','))
  const channel = data.incoming_webhook.channel_id
  if (
    !scopes.split(',').every((s) => allowed.has(s)) ||
    !/^C[A-Z0-9]+$/.test(channel) ||
    !/^U[A-Z0-9]+$/.test(data.bot_user_id) ||
    !data.incoming_webhook.channel.startsWith('#')
  )
    throw Error()
  return JSON.stringify({ channel, bot: data.bot_user_id, token: data.access_token })
}
function item(message, bot) {
  if (
    !timestamp(message.ts) ||
    message.type !== 'message' ||
    (message.subtype && message.subtype !== 'bot_message')
  )
    return
  const block =
    message.blocks?.length === 1 && message.blocks[0]?.type === 'section' ? message.blocks[0].text : null
  const plain = block?.type === 'plain_text'
  const text = plain ? block.text : message.text
  if (typeof text !== 'string' || !text.trim() || containsSecret(text)) return
  const editable =
    message.user === bot &&
    plain &&
    text.length <= 700 &&
    !message.attachments?.length &&
    !message.files?.length
  const version = createHash('sha256')
    .update(JSON.stringify([message.ts, message.edited?.ts, text]))
    .digest('hex')
  return { id: message.ts, text: text.slice(0, 1200), editable, version }
}
// The device never receives a workspace-wide bot token. Channel and identity
// come exclusively from the sealed OAuth grant, even if the caller supplies IDs.
async function slackAction(input, grant, request, signal) {
  const { channel, bot, token } = grant
  const { op, text, ts, version } = input
  const write = op === 'update' || op === 'post'
  if ((!write && op !== 'history') || Object.hasOwn(input, 'channel')) return { status: 'rejected' }
  if (
    write &&
    (typeof text !== 'string' ||
      !text.trim() ||
      text.length > 700 ||
      /(?:@(?:channel|here|everyone)\b|<[@!#]|[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069])/i.test(
        text,
      ) ||
      containsSecret(text) ||
      unsafeInstruction(text) ||
      underageDisclosure(text) ||
      urgent(text))
  )
    return { status: 'rejected' }
  const headers = { Authorization: 'Bearer ' + token }
  if (op !== 'post') {
    if (op === 'update' && (!timestamp(ts) || typeof version !== 'string')) return { status: 'rejected' }
    const params = new URLSearchParams({ channel, limit: op === 'update' ? '1' : '15' })
    if (op === 'update') {
      params.set('latest', ts)
      params.set('inclusive', 'true')
    }
    const r = await request('https://slack.com/api/conversations.history?' + params, { signal, headers })
    const data = await r.json()
    if (!r.ok || !data.ok || !Array.isArray(data.messages)) {
      const code = [
        'not_in_channel',
        'channel_not_found',
        'missing_scope',
        'invalid_auth',
        'token_revoked',
        'ratelimited',
        'account_inactive',
        'not_allowed_token_type',
      ].includes(data.error)
        ? data.error
        : 'unavailable'
      // Fixed categories only. Never log a token, workspace, channel or response body.
      console.warn('Slack read failed', code)
      if (['not_in_channel', 'channel_not_found'].includes(code)) return { status: 'membership' }
      if (code === 'ratelimited' || r.status === 429) return { status: 'limited' }
      return { status: 'rejected' }
    }
    const items = data.messages.map((v) => item(v, bot)).filter(Boolean)
    if (op === 'history') return { items }
    const target = items[0]
    if (!target?.editable || target.id !== ts || target.version !== version || target.text === text)
      return { status: 'stale' }
  }
  const update = op === 'update'
  const body = {
    channel,
    ...(update ? { ts } : { unfurl_links: false, unfurl_media: false }),
    blocks: [{ type: 'section', text: { type: 'plain_text', text, emoji: false } }],
  }
  try {
    const r = await request('https://slack.com/api/' + (update ? 'chat.update' : 'chat.postMessage'), {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
      signal,
      body: JSON.stringify(body),
    })
    const data = await r.json()
    if (r.status >= 500) return { status: 'unknown' }
    if (!r.ok || !data.ok)
      return {
        status: ['channel_not_found', 'not_in_channel'].includes(data.error) ? 'membership' : 'rejected',
      }
    if (input.verify === true && !update) {
      const blocks = data.message?.blocks
      if (
        !Array.isArray(blocks) ||
        blocks.length !== 1 ||
        blocks[0]?.text?.type !== 'plain_text' ||
        blocks[0].text.text !== text
      )
        return { status: 'unknown' }
    }
    if (data.channel !== channel || !timestamp(data.ts) || (update && data.ts !== ts))
      return { status: 'unknown' }
    if (input.reference === true && data.message?.ts === data.ts) {
      const row = item(data.message, bot)
      if (row?.editable && row.text === text) return { status: 'saved', items: [row] }
    }
    return { status: 'saved' }
  } catch {
    return { status: 'unknown' }
  }
}
module.exports = { slackAction, grant, scopes }
