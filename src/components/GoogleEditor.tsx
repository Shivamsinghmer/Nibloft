import { useCallQuestion } from '../hooks/useCallQuestion'
import { spokenAddress } from '../services/callQuestions'
import React, { useEffect, useRef, useState } from 'react'
import { Alert } from '../services/dialogs'
import { TextInput, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { draftStep } from '../services/api'
import { executeApproved } from '../services/accounts'
import { apps, type Account, type Draft } from '../services/connected'
import { validWork, type GoogleWork } from '../services/googleWrites'
import { permittedText } from '../services/digest'
import { formats, selectedPart, parseGrid, parseSlides } from '../services/workspace'
import { WorkspacePreview } from './WorkspacePreview'
import { Action, Txt, styles as s, sub, purple } from '../ui'

type Props = {
  followRead?: (text: string) => boolean
  capture: (item: import('../services/lookups').Entry) => void
  chatResult: boolean
  starting: (label: string) => void
  trail: import('../services/chatTools').ActivityStep[]
  draft: Draft
  dismiss: () => void
  work: GoogleWork
  account?: Account | null
  busy: boolean
  run: (fn: () => Promise<void>) => Promise<void>
  signal: AbortSignal
  finish: (status: 'saved' | 'unknown', work: GoogleWork, fileId?: string) => Promise<void>
  next?: () => void
  back: () => void
}

export function GoogleEditor({
  followRead,
  capture,
  draft,
  dismiss,
  chatResult,
  starting,
  trail,
  work,
  account,
  busy,
  run,
  signal,
  finish,
  back,
  next,
}: Props) {
  const { t, stop, live, level, restricted, who, provider, language } = useSession()
  const [w, set] = useState(work)
  const [notes, instruct] = useState(work.prompt || '')
  const isMail = draft.app === 'gmail',
    share = w.kind === 'share',
    reply = w.kind === 'reply'
  const allowed =
    !!account && (w.kind === 'read' || !!account.twoWay) && live && !restricted && level >= 5 && !busy
  const label = (send: boolean) =>
    t(
      isMail
        ? send
          ? 'Send'
          : 'Save draft'
        : share
          ? 'Share file'
          : w.kind === 'edit'
            ? 'Save changes'
            : 'Create file',
    )
  const role = t('Viewer') + ' · ' + t('Email invitation')
  const part = selectedPart(w)
  const reading = w.kind === 'read'
  const shared = w.preview?.shared || w.file?.shared ? t('Shared file') : ''
  const preview = (send: boolean) => {
    const a = account
    if (!a || !allowed) return
    stop()
    const snapshot = { ...w, send }
    if (!validWork(snapshot, draft.app, a.id, Date.now())) return
    const deadline = Date.now() + 120000
    const message = [
      a.label,
      reply ? w.source?.sender : undefined,
      w.to ? '→ ' + w.to : '',
      share ? role : shared,
      isMail && draft.workflow?.link ? t('Sharing this link keeps existing file permissions.') : undefined,
      t('Check the result'),
      w.title,
      !isMail && w.source ? 'https://drive.google.com/open?id=' + w.source.id : '',
      w.file ? [w.file.before, '↓'].join('\n') : '',
      part ? [part.add ? t('Add') : part.label, part.text, '↓'].filter(Boolean).join('\n') : '',
      share
        ? ''
        : w.kind === 'create' && w.format === 'sheets'
          ? parseGrid(w.body)
              .map((row, i) => i + 1 + '   ' + row.join('  |  '))
              .join('\n')
          : w.kind === 'create' && w.format === 'slides'
            ? parseSlides(w.body)
                .map((s, i) => i + 1 + '   ' + s.join('\n'))
                .join('\n\n')
            : w.body,
    ]
      .filter(Boolean)
      .join('\n\n')
    Alert.alert(
      label(send) + ' · ' + (w.format ? formats[w.format].name : apps[draft.app]),
      message,
      [
        { text: t('Cancel'), style: 'cancel', onPress: draft.workflow?.guided ? dismiss : undefined },
        ...(draft.workflow?.guided ? [{ text: t('Edit') }] : []),
        {
          text: label(send),
          onPress: () =>
            void run(async () => {
              if (
                signal.aborted ||
                Date.now() > deadline ||
                !validWork(snapshot, draft.app, a.id, Date.now())
              )
                throw Error('stale')
              starting(
                isMail
                  ? send
                    ? 'Send'
                    : 'Save draft'
                  : share
                    ? 'Share file'
                    : w.kind === 'edit'
                      ? 'Save changes'
                      : 'Create file',
              )
              let fileId: string | undefined
              const result = await executeApproved(
                { ...draft, google: snapshot },
                a.id,
                signal,
                (id) => {
                  fileId = id
                },
                capture,
              )
              if (signal.aborted) return
              if (result === 'stale') throw Error('stale')
              if (result !== 'unknown' && result !== 'saved') throw Error('rejected')
              await finish(result, snapshot, fileId)
              if (
                result === 'saved' &&
                (chatResult ||
                  (draft.workflow?.guided && draft.workflow.index + 1 < draft.workflow.steps.length))
              )
                return
              Alert.alert(label(send), t(result === 'saved' ? 'Done' : 'Check the app before retrying'))
            }),
        },
      ],
      undefined,
      trail,
    )
  }
  const answered = useRef(false)
  const missing =
    !allowed || reading
      ? undefined
      : (share || (isMail && !reply && w.send)) && !w.to.trim()
        ? 'recipient'
        : !w.title.trim() && !w.source
          ? 'title'
          : isMail && !w.body.trim()
            ? 'body'
            : undefined
  useCallQuestion(allowed && reading && followRead ? 'goal' : missing, (text) => {
    if (reading && followRead && allowed && !signal.aborted) return followRead(text)
    if (!missing || signal.aborted || !allowed) return false
    const value = missing === 'recipient' ? spokenAddress(text) : text
    if (!value || (missing === 'title' && value.length > 200)) return false
    answered.current = true
    set({ ...w, [missing === 'recipient' ? 'to' : missing]: value })
    return true
  })
  useEffect(() => {
    if (!answered.current) return
    answered.current = false
    if (!missing && allowed && account && validWork(w, draft.app, account.id, Date.now())) preview(!!w.send)
  }, [w])
  const offered = useRef(false)
  useEffect(() => {
    if (offered.current || !draft.workflow?.guided || !allowed || !account || reading || signal.aborted)
      return
    offered.current = true
    if (validWork(w, draft.app, account.id, Date.now())) preview(!!w.send)
  }, [allowed, account?.id])
  function assist() {
    if (!notes.trim() || !permittedText(notes) || busy || !live || restricted || level < 5) return
    stop()
    const task = isMail
      ? 'email'
      : w.format === 'sheets'
        ? 'spreadsheet in simple comma-separated rows. Include a header row. Use at most 20 rows and 8 columns. No Markdown, quotes, embedded commas, or formulas'
        : w.format === 'slides'
          ? 'slide deck. For each slide use a title on one line and short body below. Separate slides by a blank line. Maximum 12 slides. No Markdown'
          : 'short plain text document'
    Alert.alert(t('Help me write'), notes, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Help me write'),
        onPress: () =>
          void run(async () => {
            const body = await draftStep(
              { level, who, language: language[0] },
              'Write only the body of a ' +
                task +
                ' in my selected language. No placeholders or subject line. Use only these notes. ' +
                notes,
              [],
              signal,
              provider,
            )
            if (!signal.aborted) set({ ...w, body })
          }),
      },
    ])
  }
  const field = (key: 'title' | 'to' | 'body' | 'notes', caption: string, fixed = false) => {
    const multi = key === 'body' || key === 'notes'
    const value = key === 'notes' ? notes : w[key]
    return (
      <View style={{ gap: 6 }}>
        <Txt size={14} font="Bold" color={sub}>
          {caption}
        </Txt>
        {fixed ? (
          <Txt font="Bold" size={16}>
            {value}
          </Txt>
        ) : (
          <TextInput
            testID={'google-' + key}
            accessibilityLabel={caption}
            value={value}
            multiline={multi}
            autoCapitalize={key === 'to' ? 'none' : 'sentences'}
            autoCorrect={key !== 'to'}
            keyboardType={key === 'to' ? 'email-address' : 'default'}
            editable={!busy}
            maxLength={key === 'to' ? 254 : key === 'title' ? 240 : key === 'notes' ? 600 : 8000}
            style={[
              s.input,
              {
                flex: 0,
                backgroundColor: 'white',
                borderRadius: 15,
                padding: 14,
                minHeight: multi ? (key === 'notes' ? 68 : 154) : 50,
                maxHeight: 320,
                textAlignVertical: multi ? 'top' : 'center',
              },
            ]}
            onChangeText={(v) => (key === 'notes' ? instruct(v) : set({ ...w, [key]: v }))}
          />
        )}
      </View>
    )
  }
  const button = (send: boolean, soft = false) => (
    <Action
      soft={soft}
      disabled={!allowed || !account || !validWork({ ...w, send }, draft.app, account.id, Date.now())}
      icon={send || share ? 'send' : 'check'}
      text={label(send)}
      onPress={() => preview(send)}
    />
  )
  return (
    <>
      <View style={{ gap: 14, backgroundColor: '#F0ECFF', padding: 16, borderRadius: 22 }}>
        <Txt font="Round" size={20} color={purple}>
          {t(
            reading
              ? 'Read only'
              : reply
                ? 'Reply'
                : isMail
                  ? 'New email'
                  : share
                    ? 'Share file'
                    : w.kind === 'edit'
                      ? 'Edit'
                      : 'Create file',
          )}
        </Txt>
        {!!w.source?.sender && <Txt size={14}>{w.source.sender}</Txt>}
        {!reading &&
          (isMail || share) &&
          field(
            'to',
            draft.workflow?.guided && !reply && !w.to ? t('Who should receive this?') : t('Recipient'),
            reply,
          )}
        {field('title', isMail ? t('Subject') : t('Title'), reply || !!w.source)}
        {share && (
          <Txt font="Bold" color={purple}>
            {role}
          </Txt>
        )}
        {!!shared && (
          <Txt color="#973958" font="Bold">
            {shared}
          </Txt>
        )}
        {reading && w.file && <Txt>{w.file.before}</Txt>}
        {reading && isMail && <Txt>{w.body}</Txt>}
        {w.preview && <WorkspacePreview work={w} set={set} busy={busy} />}
        {w.kind === 'create' && w.format === 'sheets' && (
          <Txt size={14} color={sub}>
            {'A1:H20 · ≤ 20 × 8\nA, B, C\n1, 2, 3'}
          </Txt>
        )}
        {(w.kind === 'create' || part?.add) && w.format === 'slides' && (
          <Txt size={14} color={sub}>
            {t('Title') + ' 1\n' + t('Your message') + '\n\n' + t('Title') + ' 2\n…'}
          </Txt>
        )}
        {!share &&
          !reading &&
          (!w.preview || (part && !part.locked)) &&
          field('body', part ? (part.add ? t('Add') : t('Edit') + ' · ' + part.label) : t('Your message'))}
        {!reading && !share && w.kind !== 'edit' && (
          <>
            {field('notes', t('Writing instructions') + ' · ' + t('Optional'))}
            <Action
              soft
              icon="spark"
              disabled={busy || !live || !permittedText(notes)}
              text={t('Help me write')}
              onPress={assist}
            />
          </>
        )}
      </View>
      {!reading && (
        <>
          <Txt size={14} color={sub}>
            {t('Review before sending')}
          </Txt>
          {isMail && w.send ? button(true) : button(false)}
          {isMail &&
            !w.savedDraft &&
            !draft.workflow?.goal &&
            (w.send ? button(false, true) : button(true, true))}
        </>
      )}
      {reading && next && <Action disabled={busy || !allowed} icon="next" text={t('Next')} onPress={next} />}
      {(!draft.workflow || reading) && (
        <Action soft disabled={busy} icon="back" text={t('Back')} onPress={back} />
      )}
    </>
  )
}
