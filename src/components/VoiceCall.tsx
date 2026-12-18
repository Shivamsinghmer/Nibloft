import { clockMessage } from '../services/deviceClock'
import { fetch as streamFetch } from 'expo/fetch'
import { useCallFeedback } from '../hooks/useCallFeedback'
import { questionText } from '../services/callQuestions'
import { AppMarks, marksIn } from './AppMarks'
import { CallStage } from './CallStage'
import { Horizon } from './Horizon'
import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  unsafeReply,
} from '../../supabase/functions/_shared/guardrails'
import { callWords } from './CallNotes'
import { callExcerpts, openingFor } from '../services/callNotes'
import { tools } from '../services/chatTools'
import { voiceProposal } from '../services/callActions'
import { taskFollowUp } from '../services/taskFollowUp'
import { agentReply } from '../services/api'
import { activityNames, localTime, parseAction } from '../services/actions'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { proposalName } from '../services/connected'
import { Alert, currentDialog } from '../services/dialogs'
import { RecoveryNotice } from './RecoveryNotice'
import { AppState, Keyboard, Linking, View } from 'react-native'
import { intentOf, conversationMotion, responseFor } from '../model'
import { useSession } from '../hooks/useSession'
import { microphoneReady } from '../services/microphone'
import { canCall, startCall, type CallPhase } from '../services/call'
import { Action, Icon, Round, Mascot, Tap, Txt, purple, sub } from '../ui'

const labels = {
  en: [
    'Call',
    'Speech is sent to our AI service, which may keep audio and transcripts. Clear one-time reminders save automatically. Undo within 8 seconds before we send them to Clock. Starting fresh shares no saved notes. During a spoken question, the mic listens for one answer for up to 20 seconds. It pauses for approvals. Calls end after 3 minutes.',
    'Connecting…',
    'Listening',
    'Speaking',
    'End call',
    'Mute',
    'Unmute',
    'Mic off',
  ],
  hi: [
    'कॉल',
    'आपकी आवाज़ सीधे हमारी AI वॉइस सेवा को भेजी जाएगी। यह सेवा ऑडियो और बातचीत का टेक्स्ट रख सकती है। एक बार के स्पष्ट रिमाइंडर अपने आप जुड़ेंगे। आप उन्हें हटा सकते हैं। नई कॉल में सहेजे गए नोट नहीं भेजे जाएंगे। सवाल के दौरान माइक एक जवाब के लिए 20 सेकंड तक चालू रहेगा। मंज़ूरी देते समय माइक बंद रहेगा। कॉल 3 मिनट में बंद हो जाएगी।',
    'जुड़ रहे हैं…',
    'सुन रहा है',
    'बोल रहा है',
    'कॉल बंद करें',
    'म्यूट करें',
    'अनम्यूट करें',
    'माइक बंद है',
  ],
  mix: [
    'Call',
    'Aapki awaaz seedhe hamari AI voice service ko jayegi. Yeh service audio aur transcript rakh sakti hai. Clear one-time reminders khud save honge. Aap undo kar sakte ho. Nayi call mein saved notes share nahi honge. Sawaal ke dauraan mic ek jawab ke liye 20 seconds tak on rahega. Approval ke waqt mic band rahega. Call 3 minute mein band ho jayegi.',
    'Connect ho raha hai…',
    'Sun raha hai',
    'Bol raha hai',
    'Call band karein',
    'Mute',
    'Unmute',
    'Mic band hai',
  ],
}
function copy(code: string) {
  return labels[code === 'hi-IN' ? 'hi' : code === 'hinglish' ? 'mix' : 'en']
}
export function VoiceCall({ disabled, home = false }: { disabled: boolean; home?: boolean }) {
  const { name, language, live, open, go, regional, level, panel } = useSession()
  const [call] = copy(language[0])
  if (
    !canCall ||
    level < 5 ||
    !regional ||
    (!home && !!panel) ||
    !['en-IN', 'hi-IN', 'hinglish', 'auto'].includes(language[0])
  )
    return null
  return (
    <Tap
      disabled={disabled}
      label={call + ' · ' + name}
      onPress={() => {
        if (home) go('chat')
        open(live ? 'callStart' : 'live')
      }}
      style={{
        backgroundColor: home ? '#E8E5FF' : '#ECE6FF',
        borderRadius: home ? 18 : 22,
        minHeight: home ? 54 : 44,
        justifyContent: 'center',
        paddingHorizontal: home ? 21 : 12,
        marginEnd: home ? 0 : 6,
      }}
    >
      <Icon n="audio" color={purple} size={20} />
      <Txt size={15} color={purple} font="Bold" style={{ marginStart: 6 }}>
        {call}
      </Txt>
    </Tap>
  )
}

export function CallSetup() {
  const {
    language,
    live,
    stop,
    t,
    beginCall,
    who,
    name,
    recall,
    lang,
    waiting,
    work,
    busy,
    level,
    regional,
    listening,
    open,
  } = useSession()
  const [call, info] = copy(language[0])
  const words = callWords(lang)
  const mounted = useRef(true)
  const requesting = useRef(false)
  const [denied, deny] = useState(false)
  const [starting, start] = useState(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const note = !listening ? recall.findCall(recall.focus?.call ? recall.focus.at : undefined) : undefined
  const intro = note ? openingFor(note, lang) : undefined
  const disabled = starting || waiting || !!work || busy
  async function begin(at?: number) {
    if (disabled || requesting.current || !mounted.current || AppState.currentState !== 'active') return
    Keyboard.dismiss()
    stop()
    requesting.current = true
    start(true)
    const ready = await microphoneReady().catch(() => false)
    requesting.current = false
    if (!mounted.current) return
    start(false)
    if (AppState.currentState !== 'active') return
    if (!ready) return deny(true)
    beginCall(at)
  }
  if (!canCall || !live || level < 5 || !regional) return null
  return (
    <>
      <View
        style={{
          borderRadius: 22,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <Horizon who={who} />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: '#19153444' }}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt font="Bold" color="white" size={24}>
            {name}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon n="audio" size={19} color="white" />
            <Txt color="white" size={15} style={{ flexShrink: 1 }}>
              {language[1]}
            </Txt>
          </View>
        </View>
        <Mascot who={who} size={98} model still />
      </View>
      <Txt color={sub} size={15} style={{ lineHeight: 22, paddingHorizontal: 4 }}>
        {info}
      </Txt>
      {denied && (
        <RecoveryNotice
          id="mic-denied"
          symbol="micOff"
          title={t('Voice unavailable')}
          detail={t('Microphone access was declined. You can still type in Chat.')}
          action={{
            label: t('Settings'),
            icon: 'gear',
            press: () =>
              void Linking.openSettings().catch(() =>
                Alert.alert(t('Settings'), t('Microphone access was declined. You can still type in Chat.')),
              ),
          }}
          close={{ label: t('Close'), press: () => deny(false) }}
        />
      )}
      {recall.ready && !listening && (
        <Tap
          style={{ padding: 10, borderRadius: 14, backgroundColor: '#EEE9FF' }}
          onPress={() => open('memory')}
        >
          <Icon n="bookmark" size={16} color={purple} />
          <Txt size={14} color={purple} style={{ flex: 1, marginHorizontal: 9 }}>
            {recall.book.calls
              ? recall.storage.locations.calls
                ? recall.cloud.copy[0] + ' · ' + words.title
                : words.save
              : words.review}
          </Txt>
          <Icon n="sliders" color={purple} size={17} />
        </Tap>
      )}
      {intro && note && (
        <>
          <View style={{ padding: 16, gap: 8, borderRadius: 20, backgroundColor: 'white' }}>
            <Txt font="Bold" color={purple} size={14}>
              {words.last}
            </Txt>
            <Txt>{intro}</Txt>
            <Txt color={sub} size={13}>
              {words.say}
            </Txt>
          </View>
          <Action icon="voice" disabled={disabled} text={words.resume} onPress={() => void begin(note.at)} />
        </>
      )}
      <Action
        icon="mic"
        soft={!!intro}
        disabled={disabled}
        text={intro ? words.fresh : call}
        onPress={() => void begin()}
      />
    </>
  )
}

export function CallPrivacy() {
  const { language, lang, setCalling, name, question, answering, asking, setQuestion, typing } = useSession()
  const active = !!question && answering === question && !typing && !currentDialog()
  const prompting = !!question && asking === question
  const state =
    prompting && active
      ? copy(language[0])[4] + ' · ' + copy(language[0])[3]
      : active
        ? copy(language[0])[3]
        : prompting
          ? copy(language[0])[4]
          : undefined
  const paused =
    language[0] === 'hi-IN' ? 'माइक बंद है' : language[0] === 'hinglish' ? 'Mic band hai' : 'Mic paused'
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
        backgroundColor: '#EDE7FF',
        borderRadius: 18,
        padding: 10,
        marginBottom: 10,
      }}
    >
      <Icon
        n={active ? 'mic' : prompting ? 'hear' : 'micOff'}
        size={18}
        color={active ? '#087255' : purple}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <Txt accessibilityLiveRegion="polite" font="Bold" color={active ? '#087255' : purple} size={13}>
          {name} · {state || paused}
        </Txt>
        {!!question && <Txt size={14}>{questionText(question.kind, lang)}</Txt>}
      </View>
      {!!question && !typing && (
        <Round
          icon={active || prompting ? 'micOff' : 'mic'}
          label={active || prompting ? paused : copy(language[0])[3]}
          size={44}
          onPress={() => setQuestion({ ...question, manualPause: active || prompting })}
        />
      )}
      <Tap
        onPress={() => setCalling(false)}
        style={{
          padding: 9,
          minHeight: 44,
          borderRadius: 16,
          justifyContent: 'center',
          backgroundColor: '#FFE4EB',
          maxWidth: '33%',
        }}
      >
        <Txt font="Bold" size={13} color="#A12547" style={{ flexShrink: 1 }}>
          {copy(language[0])[5]}
        </Txt>
      </Tap>
    </View>
  )
}

export function CallRoom() {
  const session = useSession()
  const {
    name,
    who,
    level,
    language,
    t,
    match,
    open,
    review,
    live,
    messages,
    panel,
    setCalling,
    offerCallAction,
  } = session
  const code = language[0]
  const [, , connecting, listening, speaking, hangup, mute, unmute, micOff] = copy(code)
  const [muted, setMuted] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [phase, setPhase] = useState<CallPhase>('connecting')
  const [expression, express] = useState(1)
  const [seconds, setSeconds] = useState(0)
  const [preparing, prepare] = useState(false)
  const [pending, thinking] = useState(false)
  const [failedReply, replyError] = useState(false)
  const resumed = session.resumeAt ? session.recall.findCall(session.resumeAt) : undefined
  const initialAction = useRef(messages.at(-1)?.action)
  const latest = useRef(session)
  const pause = useRef(false)
  const job = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    latest.current = session
    pause.current = !!panel || preparing
  })
  const last = messages.at(-1)?.action !== initialAction.current ? messages.at(-1)?.action : undefined
  const status = last && 'status' in last ? last.status : undefined
  const feedback = useCallFeedback(last, phase !== 'connecting')
  async function toggleMic() {
    const call = feedback.transport.current
    if (!call || switching) return
    setSwitching(true)
    const next = await call.setMuted(!muted)
    if (call === feedback.transport.current) {
      setMuted(next)
      setSwitching(false)
    }
  }
  const saved = last?.type === 'plan' && status === 'saved'
  const undoLabel = code === 'hi-IN' ? 'हटाएँ' : code === 'hinglish' ? 'Hatao' : 'Undo'
  const clock = saved ? session.tasks.find((task) => task.run === last.id)?.clock : undefined
  const undoable = saved && last.voiceReminder && session.tasks.some((task) => task.run === last.id)
  async function undo(id: string) {
    if (await latest.current.undoRun(id)) latest.current.closePlan(id, 'dismissed')
  }
  const again = last && (!status || saved)
  const lastTitle =
    last?.type === 'plan'
      ? (session.tasks.find((item) => item.run === last.id)?.name ?? last.steps[0].title)
      : last?.type === 'tool'
        ? last.goal
          ? t('Plan with my apps')
          : last.external
            ? proposalName(last.external)
            : last.key === 'routine' || last.key === 'disableRoutine'
              ? session.briefing.labels[0]
              : t(tools[last.key][0])
        : last
          ? t(activityNames[last.type])
          : ''
  useEffect(() => {
    if (!live || !canCall || AppState.currentState !== 'active') {
      setCalling(false)
      return
    }
    let alive = true
    let unrelatedTurn: typeof initialAction.current
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000)
    function offer(action: Parameters<typeof offerCallAction>[0]) {
      if (!alive || latest.current.panel || !latest.current.inCall) return
      pause.current = true
      latest.current.offerCallAction(action)
    }
    function context() {
      const { resumeAt, recall, listening } = latest.current
      if (!resumeAt || listening || !alive) return []
      const item = recall.findCall(resumeAt)
      return item ? callExcerpts(item) : []
    }
    async function plan(text: string) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 22000)
      job.current = controller
      prepare(true)
      pause.current = true
      try {
        const result = await agentReply(
          { who, level, language: code },
          text,
          [],
          false,
          session.provider,
          controller.signal,
          localTime(new Date()),
          true,
          context(),
        )
        if (!alive || controller.signal.aborted) return
        const action = parseAction(result.action, Date.now())
        if (action?.type !== 'plan') throw Error('plan')
        offer(action)
      } catch {
        if (alive) Alert.alert(t('My little plan'), t('Couldn’t connect. Try again.'))
      } finally {
        clearTimeout(timeout)
        job.current = null
        if (alive) prepare(false)
      }
    }
    let background = false
    const end = startCall(
      { who, level, language: code },
      setPhase,
      (failed, limitReached) => {
        if (!alive) return
        alive = false
        job.current?.abort()
        setCalling(false)
        latest.current.setCallExit(
          background ? 'background' : limitReached ? 'limit' : failed ? 'failed' : undefined,
        )
      },
      (text) => {
        if (!alive) return false
        const current = latest.current
        const intent = intentOf(text, match)
        express(text ? conversationMotion(intent, false, text) : 2)
        if (!text || current.busy || job.current || !current.inCall) return true
        if (current.panel && !feedback.canAnswer()) return true
        if (
          intent === 'danger' ||
          underageDisclosure(text) ||
          containsSecret(text) ||
          unsafeInstruction(text)
        ) {
          current.notebook.current?.discard()
          setCalling(false)
          if (underageDisclosure(text)) current.restrictSession()
          if (intent === 'danger') Alert.alert(t('Your companion'), t(responseFor('danger', who, 0, false)))
          else if (!underageDisclosure(text)) Alert.alert(t('Voice'), callWords(current.lang).invalid)
          return true
        }
        if (current.panel) {
          feedback.answer(text)
          return true
        }
        const recent = current.messages.at(-1)?.action
        if (current.listening || current.restricted || intent === 'listen') current.appContext.clear()
        if (
          recent !== initialAction.current &&
          recent?.type === 'plan' &&
          recent.voiceReminder &&
          recent.status === 'saved' &&
          recent !== unrelatedTurn &&
          /^undo(?: that(?: reminder)?)?[.!।]*$/i.test(text.trim())
        ) {
          void undo(recent.id)
          return true
        }
        const followUp =
          current.listening || current.restricted || intent === 'listen'
            ? undefined
            : (current.appContext.ask(text) ??
              taskFollowUp(text, recent === unrelatedTurn ? undefined : recent, current.tasks, Date.now()))
        const action =
          followUp ??
          voiceProposal(
            text,
            {
              level,
              t,
              tasks: current.tasks,
              briefing: current.briefing.labels[0],
              intent,
              memoryReady: current.recall.ready,
              listening: current.listening,
            },
            Date.now(),
          )
        const question =
          action?.type === 'memory' && current.resumeAt && /^(?:what|do you|can you)\b/i.test(text)
        current.notebook.current?.hear(text, !!action, current.listening, Date.now())
        if (question) return false
        if (!action) {
          unrelatedTurn = recent
          return false
        }
        if (action.type === 'draftPlan') void plan(action.text)
        else if (action.type === 'plan' && action.voiceReminder) void current.saveVoiceReminder(action)
        else offer(action)
        return true
      },
      () => pause.current || !!job.current || !!currentDialog(),
      {
        context,
        transport: streamFetch as typeof fetch,
        answering: feedback.canAnswer,
        pending: (value) => {
          if (alive) {
            thinking(value)
            if (value) replyError(false)
          }
        },
        failed: () => {
          if (alive) replyError(true)
        },
        onReply: (text) => {
          if (alive && unsafeReply(text)) {
            latest.current.notebook.current?.discard()
            setCalling(false)
            Alert.alert(t('Voice'), callWords(latest.current.lang).invalid)
            return
          }
          if (alive) {
            latest.current.notebook.current?.reply(text)
            if (!background) latest.current.setVoiceExcerpt(text)
          }
        },
      },
    )
    feedback.transport.current = end
    const watcher = AppState.addEventListener('change', (value) => {
      if (value === 'background') {
        background = true
        if (!latest.current.recall.book.calls) latest.current.notebook.current?.discard()
        end()
      }
    })
    return () => {
      alive = false
      feedback.transport.current = null
      watcher.remove()
      clearInterval(timer)
      job.current?.abort()
      end()
    }
  }, [who, level, code, live, setCalling])
  const voiceIndex = code === 'hi-IN' ? 1 : code === 'hinglish' ? 2 : 0
  const statusLabel = pending
    ? t('Let’s think it through together.')
    : failedReply && !muted && !panel && phase === 'listening'
      ? [
          'I missed that. Please say it again.',
          'मैं सुन नहीं पाया। फिर से कहें।',
          'Sun nahi paaya. Phir se kahein.',
        ][voiceIndex]
      : preparing
        ? t('Plan my day') + '…'
        : phase === 'connecting'
          ? seconds >= 6
            ? t('Still working…')
            : connecting
          : phase === 'speaking'
            ? speaking
            : muted
              ? micOff
              : listening
  return (
    <CallStage
      who={who}
      name={name}
      language={language[1]}
      seconds={seconds}
      ending={seconds >= 160 ? ['Ending soon', 'जल्द समाप्त', 'Jald khatam'][voiceIndex] : undefined}
      phase={phase}
      expression={expression}
      muted={muted}
      micOff={micOff}
      status={statusLabel}
      pending={pending || preparing}
      error={failedReply && !muted && !panel && phase === 'listening'}
      paused={!!panel}
      controls={[
        { icon: 'plus', label: t('Explore'), disabled: preparing, onPress: () => open('tools') },
        {
          icon: muted ? 'micOff' : 'mic',
          tone: muted ? 'muted' : 'active',
          label: muted ? unmute : mute,
          disabled: phase === 'connecting' || switching,
          onPress: () => void toggleMic(),
        },
        {
          icon: 'stop',
          label: t('Stop'),
          disabled: !pending && phase !== 'speaking',
          onPress: () => feedback.transport.current?.hush(),
        },
        { icon: 'endCall', tone: 'end', label: hangup, onPress: () => setCalling(false) },
      ]}
    >
      {last || resumed || feedback.result ? (
        <>
          {clock && (
            <Txt size={13} color={sub}>
              {clockMessage(session.lang, clock)}
            </Txt>
          )}
          {undoable && (
            <Tap
              disabled={session.busy}
              onPress={() => void undo(last.id)}
              style={{
                paddingHorizontal: 18,
                paddingVertical: 10,
                backgroundColor: '#EAE4FF',
                borderRadius: 22,
              }}
            >
              <Txt font="Bold" color={purple}>
                {undoLabel}
              </Txt>
            </Tap>
          )}
          {!!feedback.result && (
            <Txt center size={15} font="Bold" color={purple}>
              {feedback.result}
            </Txt>
          )}
          {last && (
            <Tap
              style={{
                borderRadius: 18,
                backgroundColor: status === 'saved' ? '#DEF6EE' : '#EAE4FF',
                padding: 12,
                width: '100%',
                maxWidth: 390,
              }}
              disabled={!again || preparing}
              onPress={() => (saved ? open('day') : review(last))}
            >
              <Icon
                n={
                  status === 'unknown'
                    ? 'refresh'
                    : status === 'dismissed' || status === 'removed'
                      ? 'close'
                      : status
                        ? 'check'
                        : 'spark'
                }
                size={19}
                color={purple}
              />
              <AppMarks
                names={
                  last.type === 'tool' && last.services
                    ? last.services
                    : marksIn(last.type === 'tool' && last.external ? proposalName(last.external) : lastTitle)
                }
              />
              <Txt style={{ flexShrink: 1, marginHorizontal: 10 }} size={14} font="Bold" color={purple}>
                {(status
                  ? t(
                      status === 'unknown'
                        ? 'Check the app before retrying'
                        : status === 'saved'
                          ? 'Done'
                          : status === 'removed'
                            ? 'Removed'
                            : 'Cancel',
                    ) + ' · '
                  : '') + lastTitle}
              </Txt>
              {again && <Icon n="next" size={17} color={purple} />}
            </Tap>
          )}
          {resumed && (
            <Tap
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 15,
                backgroundColor: '#EAE4FF',
                maxWidth: 370,
              }}
              onPress={() => open('memory')}
            >
              <Icon n="bookmark" size={17} color={purple} />
              <Txt style={{ flexShrink: 1, marginStart: 8 }} color={purple} size={13}>
                {callWords(session.lang).last} · {resumed.text}
              </Txt>
            </Tap>
          )}
        </>
      ) : null}
    </CallStage>
  )
}
