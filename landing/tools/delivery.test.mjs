import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliveryQueue, processWelcome, supabaseRPC } from '../delivery.mjs'
import { resendMailer } from '../welcome.mjs'

test('Registration posts a minimal server-only RPC and fails closed', async () => {
  const calls = []
  const call = supabaseRPC('https://example.supabase.co', 'server-key', async (url, options) => {
    calls.push([url.pathname, options.headers.apikey, JSON.parse(options.body)])
    return new Response(null, { status: calls.length === 1 ? 204 : 403 })
  })
  const store = deliveryQueue(call, null)
  await store.register('test@example.org', 'hero', 'social')
  assert.deepEqual(calls, [
    [
      '/rest/v1/rpc/join_nibloft_waitlist',
      'server-key',
      { address: 'test@example.org', form_name: 'hero', source_tag: 'social' },
    ],
  ])
  await assert.rejects(store.register('test@example.org', 'hero', null), /403/)
  store.close()
})
test('Retries use the same idempotency key and store acceptance on the matching attempt', async () => {
  const messages = [],
    acks = []
  const send = resendMailer({ apiKey: 'stub', from: 'test@example.org' }, async (url, opts) => {
    messages.push({ url, ...opts })
    return messages.length === 1
      ? Response.json({ error: 'test' }, { status: 503 })
      : Response.json({ id: 'mail-1' })
  })
  let attempt = 0
  const rpc = async (name, body) => {
    if (name === 'claim_nibloft_welcome')
      return ++attempt <= 2 ? [{ address: 'new@example.org', message_key: 'key', attempt }] : []
    assert.equal(name, 'finish_nibloft_welcome')
    acks.push(body)
  }
  assert(await processWelcome(rpc, send))
  assert(await processWelcome(rpc, send))
  assert.equal(await processWelcome(rpc, send), false)
  assert.deepEqual(acks, [
    { message_key: 'key', attempt: 1, provider_id: null },
    { message_key: 'key', attempt: 2, provider_id: 'mail-1' },
  ])
  assert.equal(messages.length, 2)
  for (const call of messages) {
    assert.equal(call.url, 'https://api.resend.com/emails')
    assert.equal(call.headers['Idempotency-Key'], 'nibloft-welcome/key')
    const msg = JSON.parse(call.body)
    assert.deepEqual(msg.to, ['new@example.org'])
    assert.equal(msg.subject, 'Your Nibloft waitlist confirmation')
    assert.equal(msg.from, 'Nibloft <test@example.org>')
    assert.match(msg.text, /Your spot is confirmed/)
    assert.match(msg.text, /email you when Nibloft is ready/)
    assert.doesNotMatch(msg.text, /https?:\/\//)
    assert.equal(msg.html, undefined)
    assert.equal(msg.attachments, undefined)
  }
})
