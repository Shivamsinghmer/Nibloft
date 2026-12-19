const slackApi = require('./slack.cjs')
// Neither provider tokens nor pending authorizations are indexed by the shared preview code.
const { randomBytes, createHash, createCipheriv, createDecipheriv, hkdfSync } = require('node:crypto')
const nonce = () => randomBytes(32).toString('hex')
const digest = (value) => createHash('sha256').update(value).digest('hex')
const scopes = {
  gmail: 'https://www.googleapis.com/auth/gmail.readonly',
  drive: 'https://www.googleapis.com/auth/drive.metadata.readonly',
  calendar: 'https://www.googleapis.com/auth/calendar.events.owned',
  tasks: 'https://www.googleapis.com/auth/tasks',
  slack: 'incoming-webhook',
}
const writeScopes = {
  gmail: 'https://www.googleapis.com/auth/gmail.compose',
  drive: 'https://www.googleapis.com/auth/drive.file',
}
const combinedScopes = [
  scopes.calendar,
  scopes.tasks,
  scopes.gmail,
  writeScopes.gmail,
  scopes.drive,
  writeScopes.drive,
]
const knownApp = (app) => app === 'google' || Object.hasOwn(scopes, app)
const googleToken = 'https://oauth2.googleapis.com/token'
function configuration(env, app) {
  if (!knownApp(app)) return
  const slack = app === 'slack'
  const prefix = slack ? 'SLACK' : 'GOOGLE'
  const id = env[prefix + '_CLIENT_ID']?.trim(),
    secret = env[prefix + '_CLIENT_SECRET']?.trim()
  const origin = env.CONNECT_ORIGIN?.trim()
  if (!id || !secret || !origin || !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) return
  const path = '/connect/callback/' + (slack ? 'slack' : 'google')
  return { id, secret, slack, path, redirect: origin + path }
}
// Seal Google refresh tokens and Slack bot grants to their scope + displayed account. Even a phone
// with the preview code cannot query another phone's account or change its label.
function sealFor(config, app, label, token, opening = false) {
  const key = hkdfSync('sha256', config.secret, config.id, 'nibloft.connected.v1', 32)
  const data = Buffer.from(token, opening ? 'base64url' : 'utf8')
  const iv = opening ? data.subarray(0, 12) : randomBytes(12)
  const cipher = (opening ? createDecipheriv : createCipheriv)('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(JSON.stringify([app, label])))
  if (opening) {
    cipher.setAuthTag(data.subarray(12, 28))
    return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString()
  }
  const body = Buffer.concat([cipher.update(data), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}
function connections(request, env = process.env, clock = Date.now) {
  const pending = new Map()
  function cleanup() {
    for (const [key, entry] of pending) if (entry.expires <= clock()) pending.delete(key)
  }
  function callback(raw, res) {
    cleanup()
    const url = new URL('https://callback.invalid' + raw)
    const state = url.searchParams.get('state')
    const entry = pending.get(state)
    const code = url.searchParams.get('code')
    if (
      !entry ||
      entry.path !== url.pathname ||
      entry.code ||
      !code ||
      code.length > 4096 ||
      url.searchParams.has('error')
    ) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end('Connection cancelled or expired. Return to Nibloft.')
    }
    // Require both the initiating device's proof and the browser's one-time receipt.
    const receipt = nonce()
    Object.assign(entry, { code, receipt: digest(receipt), expires: clock() + 90000 })
    res.writeHead(302, {
      Location:
        (entry.sandbox ? 'niblofttest' : 'nibloft') +
        (entry.login ? '://signin?receipt=' : '://connect?receipt=') +
        receipt,
    })
    res.end()
  }
  async function handle(input, signal, end, owner = '', login) {
    // Use a different encryption context for every signed-in student's grants.
    const seal = (cfg, kind, label, token, opening) =>
      sealFor(cfg, owner ? owner + ':' + kind : kind, label, token, opening)
    if (login && (input.app !== 'google' || !['start', 'claim'].includes(input.op))) return end(400, {})
    const { app, op, challenge, verifier, state, receipt, label, handle } = input
    if (typeof app !== 'string' || !knownApp(app)) return end(400, {})
    const cfg = configuration(env, app)
    if (!cfg) return end(503, { error: 'unconfigured' })
    const { id, secret, redirect, slack, path } = cfg
    const valid = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
    cleanup()
    if (!login && app === 'google' && (op === 'refresh' || (op === 'start' && input.twoWay !== true)))
      return end(400, {})
    if (op === 'start' && valid(challenge)) {
      // Legacy preview webhooks are bearer credentials with no owner binding.
      // Students must use the sealed, channel-specific Slack grant.
      if (owner && slack && (input.twoWay !== true || env.SLACK_TWO_WAY !== '1')) return end(403, {})
      if (pending.size >= 128) return end(429, {})
      const state = nonce()
      const proof = login ? nonce() : undefined
      const twoWay =
        input.twoWay === true &&
        (slack ? env.SLACK_TWO_WAY === '1' : app === 'google' || Object.hasOwn(writeScopes, app))
      const googleScope = (
        app === 'google' ? [...combinedScopes, 'email'] : [scopes[app], twoWay && writeScopes[app], 'email']
      )
        .filter(Boolean)
        .join(' ')
      const params = new URLSearchParams({
        client_id: id,
        redirect_uri: redirect,
        state,
        scope: login
          ? 'openid email profile'
          : slack
            ? twoWay
              ? slackApi.scopes
              : scopes.slack
            : googleScope,
      })
      if (!slack) {
        params.set('response_type', 'code')
        if (login) {
          params.set('nonce', digest(proof))
          params.set('prompt', 'select_account')
        } else {
          params.set('access_type', 'offline')
          params.set('prompt', 'select_account consent')
        }
        params.set('code_challenge_method', 'S256')
        params.set('code_challenge', Buffer.from(challenge, 'hex').toString('base64url'))
      }
      pending.set(state, {
        owner,
        login: !!login,
        sandbox: input.billingSandbox === true && env.STUDENT_TEST_CREDITS === '1',
        proof,
        challenge,
        app,
        twoWay,
        path,
        expires: clock() + 300000,
      })
      return end(200, {
        state,
        url:
          (slack
            ? 'https://slack.com/oauth/v2/authorize?'
            : 'https://accounts.google.com/o/oauth2/v2/auth?') + params,
      })
    }
    const exchange = async (fields) => {
      const response = await request(slack ? 'https://slack.com/api/oauth.v2.access' : googleToken, {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: id, client_secret: secret, ...fields }).toString(),
      })
      const body = await response.json()
      if (!response.ok || body.error || !body.access_token) throw Error('authorization')
      return body
    }
    try {
      if (
        slack &&
        env.SLACK_TWO_WAY === '1' &&
        ['history', 'post', 'update'].includes(op) &&
        typeof handle === 'string' &&
        handle.length < 3000 &&
        typeof label === 'string'
      ) {
        const grant = JSON.parse(seal(cfg, 'slack', label, handle, true))
        return end(200, await slackApi.slackAction(input, grant, request, signal))
      }
      if (
        op === 'refresh' &&
        !slack &&
        typeof handle === 'string' &&
        handle.length < 3000 &&
        typeof label === 'string'
      ) {
        const binding = input.twoWay === true && Object.hasOwn(writeScopes, app) ? app + '.write' : app
        const combined = handle.startsWith('g1.')
        if (combined && input.twoWay !== true) return end(403, {})
        const token = combined
          ? seal(cfg, 'google.all.v1', label, handle.slice(3), true)
          : seal(cfg, binding, label, handle, true)
        const data = await exchange({ grant_type: 'refresh_token', refresh_token: token })
        return end(200, { access: data.access_token })
      }
      const item = pending.get(state)
      if (
        op !== 'claim' ||
        !item?.code ||
        item.owner !== owner ||
        item.login !== !!login ||
        app !== item.app ||
        !valid(verifier) ||
        digest(verifier) !== item.challenge ||
        !valid(receipt) ||
        digest(receipt) !== item.receipt
      )
        return end(403, {})
      pending.delete(state)
      const data = await exchange({
        code: item.code,
        redirect_uri: redirect,
        ...(slack ? {} : { grant_type: 'authorization_code', code_verifier: verifier }),
      })
      if (login) return await login(data.id_token, item.proof, end, data.access_token)
      if (slack) {
        const hook = data.incoming_webhook
        if (
          !hook?.channel ||
          !hook.channel_id ||
          !data.team?.name ||
          (!item.twoWay && !/^https:\/\/hooks\.slack\.com\/services\/[\w-]+\/[\w-]+\/[\w-]+$/.test(hook.url))
        )
          throw Error()
        const label = data.team.name + ' · ' + hook.channel + ' (' + hook.channel_id + ')'
        if (item.twoWay)
          return end(200, {
            label,
            channel: hook.channel,
            twoWay: true,
            handle: seal(cfg, 'slack', label, slackApi.grant(data)),
          })
        return end(200, {
          label,
          channel: hook.channel,
          handle: hook.url,
        })
      }
      const granted = new Set(data.scope?.split(' '))
      if (
        !data.refresh_token ||
        (app === 'google'
          ? combinedScopes.some((scope) => !granted.has(scope))
          : !granted.has(scopes[app]) || (item.twoWay && !granted.has(writeScopes[app])))
      )
        throw Error()
      const response = await request('https://www.googleapis.com/oauth2/v2/userinfo', {
        signal,
        headers: { Authorization: 'Bearer ' + data.access_token },
      })
      const profile = await response.json()
      if (!response.ok || !profile.email || !profile.verified_email) throw Error()
      return end(200, {
        label: profile.email,
        ...(item.twoWay ? { twoWay: true } : {}),
        handle:
          app === 'google'
            ? 'g1.' + seal(cfg, 'google.all.v1', profile.email, data.refresh_token)
            : seal(cfg, item.twoWay ? app + '.write' : app, profile.email, data.refresh_token),
      })
    } catch {
      return end(502, { error: 'authorization' })
    }
  }
  return { handle, callback }
}
module.exports = { connections }
