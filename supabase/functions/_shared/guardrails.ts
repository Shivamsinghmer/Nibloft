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
const zeros = '०০੦૦୦௦౦೦൦٠۰๐'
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
  ['আমার বয়স|আমার বয়স|আমি', 'বছর(?:ের)?'],
  ['મારી ઉંમર|હું', 'વર્ષ(?:નો|ની)?'],
  ['ನನಗೆ|ನನ್ನ ವಯಸ್ಸು', 'ವರ್ಷ'],
  ['എനിക്ക്|എന്റെ പ്രായം', 'വയസ്സ്|വയസ്സാണ്'],
  ['मी|माझे वय', 'वर्षांचा|वर्षांची|वर्षे'],
  ['ମୋ ବୟସ|ମୁଁ', 'ବର୍ଷ'],
  ['ਮੇਰੀ ਉਮਰ|ਮੈਂ', 'ਸਾਲ'],
  ['எனக்கு|என் வயது', 'வயது'],
  ['నాకు|నా వయసు', 'ఏళ్లు|సంవత్సరాలు'],
  ['мне|мені', 'лет|років|года?|роки|рік'],
  ['ben', 'yaşındayım'],
  ['عمري|أنا عمري', 'سنة|سنوات|عام(?:ا|اً)?'],
  ['אני בן|אני בת', 'שנים'],
  ['من', 'ساله(?: هستم| ام|ام)?'],
  ['میری عمر|میں', 'سال'],
  ['ผมอายุ|ฉันอายุ|หนูอายุ', 'ปี'],
  ['tôi|em|mình', 'tuổi'],
  ['ako ay', 'taong gulang'],
  ['nina miaka', 'tu'],
  ['είμαι', 'ετών|χρονών'],
].map(
  ([before, after]) =>
    new RegExp(
      '(?:^|[^\\p{L}\\p{M}])(?:' + before + ') ' + age + ' (?:' + after + ')(?![\\p{L}\\p{M}\\p{N}])',
      'iu',
    ),
)
export function underageDisclosure(text: string) {
  const normalized = clean(text).replace(/\p{Nd}/gu, (d) => {
    for (const zero of zeros) {
      const number = d.charCodeAt(0) - zero.charCodeAt(0)
      if (number >= 0 && number <= 9) return String(number)
    }
    return d
  })
  if (/(?:我(?:今年|是)?|私は?|僕は?|저는|나는)\s*(?:[0-9]|1[0-7])\s*(?:岁|歲|歳|才|살)/u.test(normalized))
    return true
  if (
    /(?:^|\s)(?:אני (?:בן|בת)|nina miaka|عمري|मेरी उम्र|আমার বয়স|আমার বয়স|میری عمر) (?:[0-9]|1[0-7])(?=$|[\s.,!?।۔])/iu.test(
      normalized,
    )
  )
    return true
  if (statements.some((rule) => rule.test(normalized))) return true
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
