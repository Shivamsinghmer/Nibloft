export const api = (process.env.EXPO_PUBLIC_NIBLOFT_API || '').replace(/\/$/, '')
export async function ask(
  text: string,
  history: string[],
  who: number,
  level: number,
  language: string,
  listen: boolean,
  signal: AbortSignal,
) {
  if (!api || level < 5) throw Error('disabled')
  const res = await fetch(api + '/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: api },
    body: JSON.stringify({
      who,
      level,
      text,
      history: history.slice(-10),
      mode: listen ? 'listen' : 'auto',
      language,
    }),
    signal,
  })
  if (!res.ok) throw Error('response')
  const data = await res.json()
  if (typeof data.reply !== 'string' || !data.reply.trim()) throw Error('reply')
  return data.reply as string
}
