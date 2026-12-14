'use strict'
const { randomUUID } = require('node:crypto')

const slots = ['ZIPPY', 'FOLIO', 'INKY']
const languages = new Map([
  ['auto', 'English'],
  ['en-IN', 'English'],
  ['hi-IN', 'Hindi'],
  ['hinglish', 'Hindi'],
])

// Only the server chooses the workspace, mascot and committed version.
function agentConfig(env) {
  const key = env.SARVAM_AGENT_API_KEY?.trim()
  const org = env.SARVAM_AGENT_ORG_ID?.trim()
  const workspace = env.SARVAM_AGENT_WORKSPACE_ID?.trim()
  const valid = (v) => /^[a-zA-Z0-9_-]{1,100}$/.test(v || '')
  if (!key || !valid(org) || !valid(workspace)) return []
  return slots.map((name) => {
    const match = /^([a-zA-Z0-9_-]{1,100})@([1-9]\d{0,6})$/.exec(env['SARVAM_AGENT_' + name]?.trim() || '')
    if (!match) return null
    return {
      key,
      endpoint:
        'https://apps.sarvam.ai/api/app-runtime/orgs/' +
        org +
        '/workspaces/' +
        workspace +
        '/apps/' +
        match[1] +
        '/url?interaction_type=call&version=' +
        match[2],
    }
  })
}
async function createSession(agents, input, request, signal, end) {
  const { level, who, language, provider } = input
  if (
    ![5, 6, 7].includes(level) ||
    ![0, 1, 2].includes(who) ||
    provider !== 'Sarvam' ||
    !languages.has(language)
  )
    return end(400, {})
  const agent = agents[who]
  if (!agent) return end(503, {})
  try {
    const res = await request(agent.endpoint, {
      headers: { 'X-API-Key': agent.key },
      signal,
      redirect: 'error',
    })
    if (!res.ok) return end(502, {})
    const { url } = await res.json()
    if (
      typeof url !== 'string' ||
      !url.startsWith('wss://apps.sarvam.ai/') ||
      new URL(url).origin !== 'wss://apps.sarvam.ai'
    )
      return end(502, {})
    // Preserve the original signed query, including its encoding.
    const params = new URLSearchParams({
      user_identifier: randomUUID(),
      user_identifier_type: 'custom',
      input_sample_rate: '16000',
      output_sample_rate: '16000',
      interaction_type: 'call',
    })
    return end(200, {
      url: url + (url.includes('?') ? '&' : '?') + params,
      language: languages.get(language),
    })
  } catch {
    return end(502, {})
  }
}
module.exports = { agentConfig, createSession }
