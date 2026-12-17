import React, { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { useCallQuestion } from '../hooks/useCallQuestion'
import { choiceIndex } from '../services/callQuestions'
import { followDraft, needsRead } from '../services/appFollowUp'
import { accountFor, executeApproved, prepareSelected } from '../services/accounts'
import { apps, blank, type Account, type Draft } from '../services/connected'
import { freshWork, type GoogleWork } from '../services/googleWrites'
import { formats } from '../services/workspace'
import type { Entry } from '../services/lookups'
import type { Tool } from '../services/chatTools'
import { Alert } from '../services/dialogs'
import { withReadSignal, type ReadRequest } from '../services/sessionReads'
import { reviewRead } from '../services/readReview'
import { Action, Tap, Txt, Icon, styles as s, sub, purple } from '../ui'
import { AppMark } from './AppMarks'
import { details } from './ConnectedResults'

export function AppFollowUp({
  tool,
  previewAccess,
  account,
  busy,
  signal,
  run,
  enter,
  cancel,
}: {
  tool: Tool
  previewAccess: (row: Entry) => ReadRequest | undefined
  account?: Account | null
  busy: boolean
  signal: AbortSignal
  run: (fn: () => Promise<void>) => Promise<void>
  enter: (draft: Draft) => void
  cancel: () => void
}) {
  const { t, appContext, live, restricted, level, lang, inCall } = useSession()
  const plan = appContext.get(tool)
  const ready = !!(
    plan &&
    account &&
    plan.rows[0].accountId === account.id &&
    live &&
    level >= 5 &&
    !restricted
  )
  const offered = useRef(false)
  function choose(row: Entry) {
    if (busy || !ready || !plan || !account || signal.aborted || appContext.get(tool) !== plan) return
    const { intent } = plan
    const needs = needsRead(row, intent)
    const access = needs ? previewAccess(row) : undefined
    const proceed = (grant = false) =>
      void run(async () => {
        const check = async () => {
          const current = await accountFor(row.app)
          if (signal.aborted || current?.id !== row.accountId || appContext.get(tool) !== plan)
            throw Error('stale')
        }
        await check()
        if (grant && !access?.allow()) throw Error('stale')
        let prepared: GoogleWork | undefined
        if (needs) {
          if (intent.kind === 'prepare' && !(row.app === 'gmail' && intent.work.kind === 'read'))
            prepared = await withReadSignal(signal, access, (abort) =>
              prepareSelected(intent.work, row, abort),
            )
          else if (row.app === 'drive')
            prepared = await withReadSignal(signal, access, (abort) =>
              prepareSelected(freshWork('read'), row, abort),
            )
          else {
            const { id, app, expires, accountId } = row
            const result = await withReadSignal(signal, access, (abort) =>
              executeApproved(
                { ...blank(app), lookup: { message: { id, app, expires, accountId } } },
                accountId,
                abort,
              ),
            )
            if (
              !Array.isArray(result) ||
              result.length !== 1 ||
              !result[0].body ||
              result[0].id !== id ||
              result[0].text !== row.text ||
              result[0].sender !== row.sender ||
              result[0].accountId !== accountId
            )
              throw Error('stale')
            prepared = { ...freshWork('read'), title: row.text, source: row, body: result[0].body }
          }
          await check()
          if (access && !access.valid()) throw Error('stale')
        }
        enter(followDraft(plan, row, Date.now(), prepared))
      })
    if (!needs) return proceed()
    const summary = [account.label, details(row, t), row.text, t('Read only')].filter(Boolean).join('\n\n')
    if (
      access &&
      (access.permitted ||
        intent.kind === 'transfer' ||
        (intent.kind === 'prepare' && intent.work.kind === 'read'))
    )
      return reviewRead(access, lang, inCall, t, summary, proceed, cancel)
    Alert.alert(t('Read') + ' · ' + (row.format ? formats[row.format].name : apps[row.app]), summary, [
      { text: t('Cancel'), style: 'cancel', onPress: cancel },
      { text: t('Read'), onPress: () => proceed() },
    ])
  }
  useCallQuestion(
    ready && !busy && plan && plan.rows.length > 1 ? 'choice' : undefined,
    (text) => {
      if (!plan) return false
      const row = plan.rows[choiceIndex(text, plan.rows.length)]
      if (!row) return false
      choose(row)
      return true
    },
    tool,
  )
  useEffect(() => {
    if (!busy && ready && !offered.current && plan?.rows.length === 1) {
      offered.current = true
      choose(plan.rows[0])
    }
  }, [ready, busy, plan])
  return (
    <>
      <Txt font="Round" size={21}>
        {t(
          !busy && !ready
            ? 'Read again'
            : plan && plan.rows.length > 1
              ? 'Which one should I use?'
              : 'Review before sending',
        )}
      </Txt>
      {ready && plan && (
        <>
          <Txt color={sub}>{account?.label}</Txt>
          {plan.rows.map((row, i) => (
            <Tap
              key={row.id}
              style={[s.card, { gap: 12, padding: 14 }]}
              disabled={busy}
              onPress={() => choose(row)}
            >
              <AppMark name={row.format || row.app} size={22} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt font="Bold" color={purple} size={13}>
                  {i + 1} · {details(row, t) || apps[row.app]}
                </Txt>
                <Txt numberOfLines={3}>{row.text}</Txt>
              </View>
              <Icon n="next" color={purple} size={17} />
            </Tap>
          ))}
        </>
      )}
      <Action text={t('Cancel')} icon="close" disabled={busy} soft onPress={cancel} />
    </>
  )
}
