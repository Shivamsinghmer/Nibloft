// Speech only. Leave the actual reply, history and action parameters untouched.
// Use a narrow list because students also ask about acronyms, units and code.
const heading =
  /\b(?:STEPS?|FIRST|NEXT|LAST|FINAL|START|DONE|NOTES?|TIPS?|EXAMPLES?|TASKS?|GOALS?|ANSWERS?|QUESTIONS?|PLAN|SUMMARY|REVIEW|RECAP|REMINDERS?|TODAY|TOMORROW)\b/g
const spelling = /\b(?:spell(?:ing|ed)?|letters?|initials?|acronym|stands? for)\b/i

export function spokenText(text: string) {
  if (spelling.test(text)) return text
  return text.replace(/\S+/g, (token) => {
    if (/[@/\\_#=]|[a-z0-9]\.[a-z0-9]/i.test(token)) return token
    return token
      .replace(/\bs-t-e-p(s?)\b/gi, 'step$1')
      .replace(/\bstep-by-step\b/gi, 'step by step')
      .replace(heading, (word) => word.toLowerCase())
      .replace(/\bsteps?\b/gi, (word) => word.toLowerCase())
  })
}
