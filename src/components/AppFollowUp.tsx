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
import { Action, Tap, Txt, Icon, styles as s, sub, purple } from '../ui'
import { AppMark } from './AppMarks'
import { details } from './ConnectedResults'

export function AppFollowUp({
  tool,
  account,
  busy,
  signal,
  run,
  enter,
  cancel,
}: {
  tool: Tool
  account?: Account | null
  busy: boolean
  signal: AbortSignal
  run: (fn: () => Promise<void>) => Promise<void>
  enter: (draft: Draft) => void
  cancel: () => void
}) {
  const { t, appContext, live, restricted, level } = useSession()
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
    const proceed = () =>
      void run(async () => {
        const check = async () => {
          const current = await accountFor(row.app)
          if (signal.aborted || current?.id !== row.accountId || appContext.get(tool) !== plan)
            throw Error('stale')
        }
        await check()
        let prepared: GoogleWork | undefined
        if (needs) {
          if (intent.kind === 'prepare') prepared = await prepareSelected(intent.work, row, signal)
          else if (row.app === 'drive') prepared = await prepareSelected(freshWork('read'), row, signal)
          else {
            const { id, app, expires, accountId } = row
            const result = await executeApproved(
              { ...blank(app), lookup: { message: { id, app, expires, accountId } } },
              accountId,
              signal,
            )
            if (
              !Array.isArray(result) ||
              result.length !== 1 ||
              !result[0].body ||
              result[0].id !== id ||
              result[0].text !== row.text ||
              result[0].accountId !== accountId
            )
              throw Error('stale')
            prepared = { ...freshWork('read'), source: row, body: result[0].body }
          }
          await check()
        }
        enter(followDraft(plan, row, Date.now(), prepared))
      })
    if (!needs) return proceed()
    Alert.alert(
      t('Read') + ' · ' + (row.format ? formats[row.format].name : apps[row.app]),
      [account.label, details(row, t), row.text, t('Read only')].filter(Boolean).join('\n\n'),
      [
        { text: t('Cancel'), style: 'cancel', onPress: cancel },
        { text: t('Read'), onPress: proceed },
      ],
    )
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
