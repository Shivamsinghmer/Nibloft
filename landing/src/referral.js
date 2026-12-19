// Only send a short label with an actual signup. Never transmit a referring URL or query.
export function referral(search, referrer) {
  const source = new URLSearchParams(search).get('utm_source')?.toLowerCase()
  if (source === 'chatgpt.com') return 'chatgpt'
  if (source && /^[a-z0-9_-]{1,64}$/.test(source)) return source
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '')
    if (['google.com', 'google.co.in', 'google.co.uk'].includes(host)) return 'google-search'
    if (host === 'bing.com') return 'bing'
    if (host === 'chatgpt.com' || host === 'chat.openai.com') return 'chatgpt'
    if (host === 'perplexity.ai') return 'perplexity'
  } catch {
    /* No usable referrer. */
  }
  return null
}
