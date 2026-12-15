import React, { useState } from 'react'
import { View, TextInput } from 'react-native'
import { useSession } from '../hooks/useSession'
import { safeNote, type CallNote } from '../services/callNotes'
import type { MemoryItem } from '../services/recall'
import { Action, Icon, Tap, Txt, styles as s, sub, purple, inks, tints } from '../ui'

const en = {
  title: 'Call note',
  last: 'Last call',
  save: 'Save call notes automatically for 30 days',
  hint: 'Keep this exchange on this phone? Edit either part or remove the reply. Audio is never saved by Nibloft.',
  fresh: 'Start fresh',
  resume: 'Resume call',
  say: 'Resume sends this note, your words and up to five recent exchanges from this call through Nibloft to the AI voice service for spoken replies.',
  use: 'Share with AI for my next reply',
  once: 'Sharing this note once',
  call: 'Call',
  help: 'Save a short exchange after each call. You can delete it from your memory book.',
  review: 'Review a short note after the call',
  invalid: 'Remove sensitive information or skip the note.',
}
const hi: typeof en = {
  title: 'कॉल का नोट',
  last: 'पिछली कॉल',
  save: 'कॉल के नोट 30 दिन तक अपने आप सहेजें',
  hint: 'इस बातचीत को फ़ोन पर रखें? दोनों हिस्से बदल सकते हैं या जवाब हटा सकते हैं। Nibloft ऑडियो नहीं सहेजता।',
  fresh: 'नई कॉल',
  resume: 'कॉल जारी रखें',
  say: 'जारी रखने पर यह नोट, आपके शब्द और इस कॉल के पिछले पाँच संवाद तक Nibloft के ज़रिए AI वॉइस सेवा को जवाब के लिए भेजे जाएंगे।',
  use: 'अगले जवाब के लिए AI से साझा करें',
  once: 'सिर्फ़ इस बार नोट साझा होगा',
  call: 'कॉल',
  help: 'हर कॉल की एक छोटी बातचीत सहेजें। यादों की किताब में इसे मिटा सकते हैं।',
  review: 'कॉल के बाद छोटा नोट देखें',
  invalid: 'निजी जानकारी हटाएं या नोट छोड़ दें।',
}
const mix: typeof en = {
  title: 'Call ka note',
  last: 'Pichhli call',
  save: 'Call notes 30 din tak khud save karein',
  hint: 'Yeh baat phone par rakhein? Dono hisse edit kar sakte hain ya reply hata sakte hain. Nibloft audio save nahi karta.',
  fresh: 'Nayi call',
  resume: 'Call jaari rakhein',
  say: 'Resume par yeh note, aapke shabd aur is call ki pichhli 5 baatein Nibloft se AI voice service ko jayengi.',
  use: 'Agle reply ke liye AI se share karein',
  once: 'Sirf is baar note share hoga',
  call: 'Call',
  help: 'Har call ki ek chhoti baat save hogi. Memory book se delete kar sakte hain.',
  review: 'Call ke baad note dekhein',
  invalid: 'Private details hata dein ya note skip karein.',
}
export const callWords = (lang: number) => (lang === 2 ? hi : lang === 3 ? mix : en)

export function ReviewCallNote({ item }: { item: CallNote }) {
  const { recall, open, lang, t, name, match, who } = useSession()
  const [text, change] = useState(item.text)
  const [reply, edit] = useState(item.reply ?? '')
  const words = callWords(lang)
  const valid = safeNote(text.trim(), match) && (!reply.trim() || safeNote(reply.trim(), match))
  function save() {
    if (!valid) return
    const at = recall.keepCall({ ...item, text: text.trim(), reply: reply.trim() || undefined })
    if (at) {
      recall.select(at)
      open('')
    }
  }
  return (
    <>
      <Txt size={15} color={sub}>
        {recall.storage.locations.calls ? words.title + ' · ' + recall.storage.labels[3] : words.hint}
      </Txt>
      {[
        [t('Your message'), text],
        [name, reply],
      ].map(
        ([label, value], i) =>
          (i === 0 || item.reply) && (
            <View
              key={i}
              style={[s.card, { gap: 7, padding: 13, backgroundColor: i ? tints[who] : 'white' }]}
            >
              <Txt font="Bold" color={i ? inks[who] : purple} size={14}>
                {label}
              </Txt>
              <TextInput
                accessibilityLabel={label}
                multiline
                value={value}
                onChangeText={i ? edit : change}
                maxLength={180}
                style={[s.input, { flex: 0, minHeight: 48 }]}
              />
            </View>
          ),
      )}
      {!valid && (
        <Txt color="#A12547" size={14}>
          {words.invalid}
        </Txt>
      )}
      <Action icon="bookmark" text={t('Save')} disabled={!valid || !recall.ready} onPress={save} />
      <Action soft icon="close" text={t('Not now')} onPress={() => open('')} />
    </>
  )
}

export function CallContinuation({ item }: { item: MemoryItem }) {
  const { recall, lang, live, open, t, name, waiting, regional } = useSession()
  const words = callWords(lang)
  return (
    <>
      {!!item.reply && (
        <Txt size={15}>
          <Txt font="Bold" size={15}>
            {name} ·{' '}
          </Txt>
          {item.reply}
        </Txt>
      )}
      {live && regional && (
        <Tap
          style={{ backgroundColor: 'white', borderRadius: 16, padding: 12 }}
          selected={recall.once}
          onPress={() => recall.select(item.at, !recall.once)}
        >
          <Icon n={recall.once ? 'check' : 'cloud'} color={purple} size={18} />
          <Txt color={purple} font="Bold" size={14} style={{ flex: 1, marginStart: 8 }}>
            {recall.once ? words.once : words.use}
          </Txt>
        </Tap>
      )}
      <Tap
        disabled={waiting}
        style={[s.chip, { alignSelf: 'flex-start' }]}
        onPress={() => open(live ? 'callStart' : 'live')}
      >
        <Icon n="voice" size={17} color={purple} />
        <Txt font="Bold" size={14} color={purple}>
          {' '}
          {live ? words.resume : t('Live replies')}
        </Txt>
      </Tap>
    </>
  )
}

export function RecentCall() {
  const { recall, lang, locale, who, resumeMemory, t } = useSession()
  const note = recall.findCall()
  if (!note || recall.focus) return null
  return (
    <Tap
      style={{ padding: 13, borderRadius: 19, backgroundColor: tints[who] }}
      onPress={() => resumeMemory(note.at)}
    >
      <Icon n="voice" color={inks[who]} />
      <View style={{ flex: 1, gap: 4, marginHorizontal: 11 }}>
        <Txt color={inks[who]} size={13} font="Bold">
          {callWords(lang).last} ·{' '}
          {new Date(note.at).toLocaleDateString(locale, { month: 'short', day: 'numeric' })} ·{' '}
          {t('Keep chatting')}
        </Txt>
        <Txt numberOfLines={2} size={15}>
          {note.text}
        </Txt>
      </View>
      <Icon n="next" color={inks[who]} />
    </Tap>
  )
}
