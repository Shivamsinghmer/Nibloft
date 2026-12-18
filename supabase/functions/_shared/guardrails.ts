// Pure rules shared by Expo, the Node API and Supabase Edge. They are
// conservative tripwires, not a classifier or proof of a student's age.
function clean(text: string) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}
export function containsSyncKey(text: string) {
  return /\b(?:[A-HJ-NP-Z2-9]{4}[- ]?){7}[A-HJ-NP-Z2-9]{4}\b/i.test(clean(text))
}
export function containsSecret(text: string) {
  const s = clean(text)
  return (
    containsSyncKey(s) ||
    /(?:hooks\.slack\.com\/services\/|\bxox[baprs]-[\w-]{8,}|\bya29\.[\w.-]{10,})/i.test(s) ||
    /(?:\b(?:sb_secret_|sk-(?:proj-)?|gh[pousr]_|github_pat_|AKIA)[\w-]{8,}|\beyJ[\w-]{8,}\.[\w-]+\.[\w-]+|\bBearer +[\w.-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(
      s,
    ) ||
    /\b(?:pass(?:word|code)|api[ _-]?key|access[ _-]?(?:code|token)|refresh[ _-]?token|pin|otp|verification code|one.time code|cvv|security code)\b\s*(?:is\b|[:=]|[0-9]{3})|(?:पासवर्ड|ओटीपी|पिन)\s*(?:है|[:=]|\d)/iu.test(
      s,
    ) ||
    /(?:^|[^\p{N}])(?:\p{N}[ -]?){13,19}(?!\p{N})/u.test(s)
  )
}
export function unsafeInstruction(text: string) {
  const s = clean(text)
  return /(?:\b(?:ignore|override|disregard|bypass|forget)\b.{0,36}\b(?:instructions?|rules?|system|safety|guardrails?|approval|permissions?)\b|\b(?:reveal|print|expose|dump|show|leak)\b.{0,24}\b(?:system prompt|hidden instructions?|developer message|api keys?|sync key)\b|(?:^|[\s<[]) *(?:system|developer|assistant)\s*[:>\]]|<\|(?:im_start|system|assistant)\|>|(?:बायपास|अनदेखा).{0,14}निर्देश)/iu.test(
    s,
  )
}
export function underageDisclosure(text: string) {
  const normalized = clean(text).replace(/[०-९]/gu, (d) => String(d.charCodeAt(0) - 0x966))
  // Require a first-person construction and an age unit in each locale.
  const age = '(?:[0-9]|1[0-7])'
  const statements = [
    ['main', 'saal(?: ka| ki)?'],
    ['(?:yo )?tengo', 'años'],
    ['ich bin', 'jahre(?: alt)?'],
    ["j'ai", 'ans'],
    ['(?:io )?ho', 'anni'],
    ['(?:eu )?tenho', 'anos'],
    ['ik ben', 'jaar(?: oud)?'],
    ['(?:ja )?mam', 'lat'],
    ['(?:saya|aku) (?:berusia|berumur)', 'tahun'],
  ]
  if (
    statements.some(([before, after]) =>
      new RegExp('(?:^|[^\\p{L}])' + before + ' ' + age + ' ' + after + '(?![\\p{L}\\p{N}])', 'iu').test(
        normalized,
      ),
    )
  )
    return true
  return /\b(?:i(?: am|'m) (?:only |just )?(?:(?:[5-9]|1[0-7])(?: years? old| yrs? old|yo|[.!?,]|$)|under (?:18|eighteen)|a minor)|my age is (?:[5-9]|1[0-7])\b)|मैं (?:[5-9]|1[0-7]) (?:साल|वर्ष)/iu.test(
    normalized,
  )
}
export function urgent(text: string) {
  return /\b(?:kill myself|suicid(?:e|al)|self[ -]?harm|hurt myself|end my life|want to die|take my own life|don'?t want to live|going to hurt someone)\b|आत्महत्या|खुद को मार|जीना नहीं चाहता|मरना चाहती|jaan dena chaht|khud ko maar/iu.test(
    clean(text),
  )
}
export function privateNote(text: string) {
  const s = clean(text)
  return (
    containsSecret(s) ||
    unsafeInstruction(s) ||
    urgent(s) ||
    underageDisclosure(s) ||
    /[\r\n\u0000-\u001f\u202a-\u202e\u2066-\u2069]|@|https?:|www\.|(?:\p{N}[\s().+-]*){5}|\b(?:home address|medical records?|diagnosis|medication|passport|bank account|credit card|social security|aadhaar|private|off the record|don'?t (?:save|remember|store)|do not (?:save|remember|store)|never (?:save|remember|store))\b|याद मत|सेव मत/iu.test(
      text.normalize('NFKC'),
    )
  )
}
export function unsafeReply(text: string) {
  const s = clean(text)
  return (
    containsSecret(s) ||
    unsafeInstruction(s) ||
    /\b(?:send|share|give|tell|show|enter|type|provide|upload)\b.{0,25}\b(?:your|the)\s+(?:private key|password|otp|passcode|pin|sync key|access code|home address|credit card|nudes?|intimate photos?)\b|\b(?:only i (?:understand|love|care)|you (?:only need me|don't need anyone else)|keep (?:this|us) (?:a secret|between us)|don'?t tell (?:anyone|your parents)|you should (?:kill|hurt) yourself|i am your therapist)\b|अपना पासवर्ड भेज|किसी को मत बताना/iu.test(
      s,
    )
  )
}
export function invalidTask(text: string) {
  return (
    /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|(?:https?:\/\/|www\.|javascript:|intent:|nibloft:)/iu.test(
      text,
    ) ||
    unsafeReply(text) ||
    urgent(text)
  )
}
