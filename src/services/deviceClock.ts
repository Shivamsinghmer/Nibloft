// Android SET_ALARM takes a time of day, never a date. Don't turn a future
// date into an earlier alarm. Use elapsed timers for short, relative requests.
export function clockRequest(due: number, now: number, daily = false, relative = false) {
  const remaining = due - now
  if (daily || !Number.isFinite(due) || remaining < 1000 || remaining > 86400000) return
  const target = new Date(due)
  const hour = target.getHours(),
    minute = target.getMinutes()
  const next = new Date(now)
  next.setHours(hour, minute, 0, 0)
  if (+next <= now) next.setDate(next.getDate() + 1)
  const kind = !relative && +next === due && remaining >= 60000 ? 'alarm' : 'timer'
  if (kind === 'timer' && remaining >= 86400000) return
  return { kind, hour, minute } as const
}

export function clockMessage(lang: number, mode: 'alarm' | 'timer' | 'local' | 'pending' | 'manage') {
  const labels = {
    alarm: ['Alarm sent to Clock', 'अलार्म Clock को भेजा', 'Clock ko alarm bheja'],
    timer: ['Timer sent to Clock', 'टाइमर Clock को भेजा', 'Clock ko timer bheja'],
    local: ['Notification only', 'सिर्फ़ सूचना', 'Sirf notification'],
    pending: [
      'Sending to Clock in 8 seconds',
      '8 सेकंड में Clock को भेजेंगे',
      '8 seconds mein Clock ko bhejenge',
    ],
    manage: [
      'To stop the phone alarm or timer, cancel it in Clock too.',
      'फ़ोन का अलार्म या टाइमर Clock में भी बंद करें।',
      'Phone ka alarm ya timer Clock mein bhi cancel karo.',
    ],
  }
  return labels[mode][lang === 2 ? 1 : lang === 3 ? 2 : 0]
}
