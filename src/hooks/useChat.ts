import { boundedReply, chatFailure, recoverText, type ChatFailure, type CallExit } from '../services/recovery'
import { statusReply } from '../services/actionReply'
import { appThread } from '../services/appFollowUp'
import { taskFollowUp, taskProposal } from '../services/taskFollowUp'
import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  unsafeReply,
} from '../../supabase/functions/_shared/guardrails'
import { callExcerpts } from '../services/callNotes'
import { connectedProposal } from '../services/connected'
import { chatTool, tools, type Tool } from '../services/chatTools'
import briefCopy from '../data/brief-copy.json'
import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { Alert } from '../services/dialogs'
import {
  dueTime,
  intentOf,
  moods,
  responseFor,
  conversationMotion,
  recentChat,
  type Message,
  type Task,
  type Preferences,
} from '../model'
import {
  containsSyncKey,
  continuedMemory,
  nextStep,
  canKeep,
  explicitMemory,
  isPersonal,
  recallQuery,
  matchMemories,
} from '../services/recall'
import type { useRecall } from './useRecall'
import { useLiveReplies } from './useLiveReplies'
import { liveEligible } from '../services/livePreference'
import { agentReply, photoReply } from '../services/api'
import {
  activityNames,
  localAction,
  localTime,
  parseAction,
  type Action,
  type Plan,
} from '../services/actions'

import { type Language } from '../services/language'
import type { useSpeech } from './useSpeech'
export function useChat(
  prefs: Preferences,
  { match, t, example, language, greeting, provider }: Language,
  { speak, stop, speakReply }: ReturnType<typeof useSpeech>,
  showChat: () => void,
  chatVisible: boolean,
  recall: ReturnType<typeof useRecall>,
  tasks: Task[],
  restrictSession: () => void,
  restricted: boolean,
  offerLookup: (tool: Tool) => void,
) {
  const { who, level } = prefs
  const audible = useRef(false)
  audible.current = chatVisible && prefs.sound
  const [messages, setMessages] = useState<Message[]>([])
  const [appContext] = useState(appThread)
  const [photo, attachPhoto] = useState('')
  const [photoError, photoNotice] = useState('')
  const [draft, write] = useState('')
  const [missed, setMissed] = useState<{ text: string; reason: ChatFailure | 'draft' }[]>([])
  const [callExit, setCallExit] = useState<CallExit>()
  const [voiceExcerpt, setVoiceExcerpt] = useState<string>()
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') setVoiceExcerpt(undefined)
    })
    return () => subscription.remove()
  }, [])
  const missedTurn = missed.at(-1)
  function dismissTurn() {
    setMissed((prev) => prev.slice(0, -1))
  }
  function editMissed() {
    if (!missedTurn || job.current) return
    const { draft: value, other } = recoverText(draft, missedTurn.text)
    write(value)
    setMissed((prev) =>
      other ? [...prev.slice(0, -1), { text: other, reason: 'draft' }] : prev.slice(0, -1),
    )
  }
  const [listening, listen] = useState(false)
  const { disconnected, ...connection } = useLiveReplies(
    liveEligible(prefs.ready, level, restricted),
    provider,
    () => Alert.alert(t('Could not save changes.')),
  )
  const { live } = connection
  useEffect(() => {
    if (!live || restricted || listening || level < 5) appContext.clear()
    return appContext.clear
  }, [appContext, live, restricted, listening, level, who, prefs.lang])
  const [waiting, wait] = useState(false)
  const [planning, planMode] = useState(false)
  const cancelled = useRef<AbortController | null>(null)
  function stopRun() {
    cancelled.current = job.current
    job.current?.abort()
  }
  function closePlan(id: string, status: Plan['status']) {
    const savedAt = status === 'saved' ? Date.now() : undefined
    setMessages((old) =>
      old.map((m) =>
        m.action?.type === 'plan' && m.action.id === id
          ? { ...m, motion: status === 'saved' ? 1 : 0, action: { ...m.action, status, savedAt } }
          : m,
      ),
    )
  }
  function resolveTool(
    tool: Tool,
    status: 'dismissed' | 'saved' | 'unknown',
    activity?: Tool['activity'],
    reviewedDue?: number,
    selectedResult?: boolean,
    cancelledStep?: Tool['cancelledStep'],
  ) {
    const savedAt = status === 'saved' ? Date.now() : undefined
    setMessages((old) =>
      old.map((m) =>
        m.action === tool
          ? {
              ...m,
              motion: status === 'saved' ? 1 : 0,
              action: {
                ...tool,
                status,
                activity,
                ...(cancelledStep ? { cancelledStep } : {}),
                savedAt,
                ...(selectedResult ? { selectedResult: true as const } : {}),
                ...(reviewedDue ? { newDue: reviewedDue } : {}),
              },
            }
          : m,
      ),
    )
  }
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clearChat() {
    attachPhoto('')
    photoNotice('')
    setVoiceExcerpt(undefined)
    setMissed([])
    setCallExit(undefined)
    appContext.clear()
    recall.select(undefined)
    recall.share(false)
    planMode(false)
    job.current?.abort()
    job.current = null
    wait(false)
    stop()
    setMessages([])
    write('')
    listen(false)
  }
  async function sendPhoto() {
    if (!photo || !live || level < 5 || restricted || waiting || job.current) return
    const text = draft.trim() || t('What’s in this photo?')
    if (intentOf(text, match) === 'danger' || underageDisclosure(text)) {
      attachPhoto('')
      photoNotice('')
      return send(text)
    }
    if (containsSecret(text) || unsafeInstruction(text)) {
      photoNotice('Please remove sensitive information.')
      return
    }
    stop()
    appContext.clear()
    photoNotice('')
    planMode(false)
    recall.select(undefined)
    recall.share(false)
    const controller = new AbortController()
    job.current = controller
    wait(true)
    try {
      const reply = await boundedReply(
        controller.signal,
        (signal) =>
          photoReply(
            { who, level, language: language[0] },
            text,
            photo,
            prefs.dash ? 'dash' : prefs.lumi ? 'lumi' : undefined,
            signal,
          ),
        35000,
      )
      if (job.current !== controller || controller.signal.aborted) return
      // The full image stays in this session only. Neither turn enters recall, tool routing or future provider history.
      setMessages((previous) => [
        ...previous.map((m, i) =>
          m.photo && i < previous.length - 6
            ? { ...m, photo: undefined, text: t('Photo') + ' · ' + m.text }
            : m,
        ),
        { mine: true, text, photo },
        { mine: false, text: reply, remote: true, motion: 1 },
      ])
      write('')
      attachPhoto('')
    } catch (error) {
      if (job.current === controller)
        photoNotice(
          error instanceof Error && error.message === 'credits'
            ? 'Monthly photo limit reached. Your photo is still attached.'
            : controller.signal.aborted
              ? 'Stopped. Photo still attached.'
              : 'Could not send. Check Pro and your connection, then try again.',
        )
    } finally {
      if (job.current === controller) {
        job.current = null
        wait(false)
      }
    }
  }
  async function send(value: string, forced?: number, mode = false) {
    const text = value.trim()
    if (!text || waiting || job.current) return
    const intent = intentOf(text, match)
    if (level >= 5 && underageDisclosure(text)) {
      restrictSession()
      if (intent === 'danger') Alert.alert(t('Your companion'), t(responseFor('danger', who, 0, false)))
      return
    }
    if (intent !== 'danger' && (containsSecret(text) || unsafeInstruction(text))) {
      Alert.alert(
        t('Chat'),
        containsSyncKey(text)
          ? recall.cloud.copy[5]
          : prefs.lang === 2
            ? 'संवेदनशील जानकारी या निर्देशों को हटाकर फिर से लिखें।'
            : 'Please rephrase without credentials, private codes or requests to bypass safety rules.',
      )
      return
    }
    stop()
    const fromDraft = value === draft
    if (
      intent !== 'danger' &&
      fromDraft &&
      !live &&
      missed.some((turn) => turn.text.trim() === text && turn.reason !== 'draft')
    ) {
      if (connection.reconnecting) connection.retryLive()
      else if (!connection.connecting) Alert.alert(t('Offline replies'), t('Your text is still here.'))
      return
    }
    if (fromDraft) {
      write('')
      setMissed((prev) => prev.filter((m) => m.text.trim() !== text))
    }
    setCallExit(undefined)
    showChat()
    const quiet = mode || intent === 'listen' || listening
    if (quiet || intent === 'danger' || forced !== undefined || planning) appContext.clear()
    const mood =
      forced === 0 || text === example(0) ? 'happy' : forced === 1 || text === example(1) ? 'sad' : ''
    const expression = conversationMotion(intent || mood, quiet, text)
    const mine: Message = { text, mine: true, motion: expression }
    if (intent === 'danger') {
      recall.select(undefined)
      recall.share(false)
      planMode(false)
      setMessages((current) => [
        ...current,
        { ...mine, text: t('Chat') },
        { mine: false, text: t(responseFor('danger', who, 0, false)), motion: 2 },
      ])
      return
    }
    if (quiet) recall.select(undefined)
    if (quiet) {
      listen(true)
      planMode(false)
    }
    let answer: Message
    const wantsPlan = planning && fromDraft && !quiet && level >= 5
    const actionLabel = (action: Action) =>
      action.type === 'tool'
        ? action.goal
          ? t('Plan with my apps')
          : action.key === 'routine' || action.key === 'disableRoutine'
            ? briefCopy[prefs.lang - 1][0]
            : t(tools[action.key][0])
        : t(action.type === 'plan' ? 'My little plan' : activityNames[action.type])
    let local: Action | undefined
    if (!quiet && forced === undefined) {
      if (level >= 5 && !restricted)
        local =
          (live && !wantsPlan ? appContext.ask(text) : undefined) ??
          (!wantsPlan ? taskFollowUp(text, messages.at(-1)?.action, tasks, Date.now()) : undefined) ??
          connectedProposal(text, level, Date.now()) ??
          localAction(text, Date.now())
      if (!local && !wantsPlan) local = chatTool(text, level, tasks, t, briefCopy[prefs.lang - 1][0])
    }
    if (wantsPlan && (!live || provider !== 'Sarvam') && !local) {
      const titles = text
        .split(/[;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (titles.length && titles.length <= 6 && titles.every((s) => s.length <= 110)) {
        local = { type: 'plan', id: 'run-' + Date.now(), steps: titles.map((title) => ({ title })) }
      } else {
        write(text)
        Alert.alert(
          t('My little plan'),
          language[0] === 'en-IN'
            ? 'Separate up to six tasks with a semicolon. Each task can have up to 110 characters.'
            : t('Add a task') + ' · 1–6 × 110',
        )
        return
      }
    }
    if (
      level >= 5 &&
      !quiet &&
      /^(?:forget (?:it|this|that|everything|my .+)|delete (?:all |my )?memories|मेरी यादें हटाओ)[.!]?$/iu.test(
        text,
      )
    )
      local = { type: 'memory' }
    const requested = recallQuery(text)
    const explicit = requested ? undefined : explicitMemory(text)
    const available =
      recall.ready && !quiet && forced === undefined && text !== example(0) && text !== example(1)
    const memories = available ? recall.book.entries : []
    const continued =
      !wantsPlan && (!local || local.type === 'day')
        ? continuedMemory(memories, text, messages.at(-1)?.memoryAt, recall.focus?.at)
        : undefined
    if (continued) local = undefined
    const selected = continued
      ? [continued]
      : available && !local && !explicit
        ? matchMemories(memories, text, recall.focus?.at)
        : []
    const focus = selected.find((item) => item.call && item.at === recall.focus?.at)
    let attached =
      focus && recall.once
        ? callExcerpts(focus)
        : recall.sharing
          ? selected.filter((item) => !item.call).map((v) => v.text)
          : []
    const lastCall =
      available &&
      /^(?:(?:what|where|do you|can you|let.s|continue|resume).{0,65}(?:last|previous|our|the) (?:voice )?call(?: about)?|(?:continue|resume) (?:our |the )?(?:voice )?call|पिछली कॉल.*|last call.*)[?.!।]*$/iu.test(
        text,
      )
        ? recall.findCall()
        : undefined
    const localRecall =
      selected.length &&
      !live &&
      !quiet &&
      !wantsPlan &&
      !['angry', 'sad', 'worry', 'tired', 'lonely'].includes(intent)
    const resultText =
      !quiet && !wantsPlan && !restricted && forced === undefined && level >= 5
        ? statusReply(text, messages.at(-1), t, prefs.lang)
        : ''
    if (resultText) {
      answer = { mine: false, text: resultText }
    } else if (local) {
      answer = { mine: false, text: actionLabel(local), action: local }
    } else if (continued && (!live || !attached.length)) {
      answer = { mine: false, text: nextStep(continued, who, prefs.lang, t), recalled: true }
    } else if (lastCall && !wantsPlan) {
      answer = {
        mine: false,
        text: [lastCall.text, lastCall.reply].filter(Boolean).join('\n'),
        recalled: true,
        memoryAt: lastCall.at,
      }
    } else if (
      available &&
      explicit &&
      !wantsPlan &&
      canKeep(text, intent, quiet) &&
      canKeep(explicit, intent, quiet)
    ) {
      answer = {
        mine: false,
        text: recall.destination,
        action: { type: 'tool', key: 'remember', note: explicit },
      }
    } else if (available && requested && !wantsPlan) {
      answer = {
        mine: false,
        text: selected.length ? selected.map((v) => '“' + v.text + '”').join('\n') : t('My memory book'),
        recalled: !!selected.length,
        memoryAt: selected.length === 1 ? selected[0].at : undefined,
        action: selected.length ? undefined : { type: 'memory' },
      }
    } else if (!live && available && !intent && isPersonal(text) && canKeep(text, intent, false)) {
      answer = { mine: false, text: nextStep({ text, at: Date.now() }, who, prefs.lang, t) }
    } else if (localRecall && !isPersonal(text)) {
      answer = {
        mine: false,
        text: '“' + selected[0].text + '”\n' + nextStep(selected[0], who, prefs.lang, t),
        recalled: true,
      }
    } else if (live && level >= 5) {
      mine.remote = true
      const controller = new AbortController()
      job.current = controller
      const timer = setTimeout(() => controller.abort(), 35000)
      setMessages([...messages, mine])
      wait(true)
      try {
        // Only search automatically when the user explicitly allows sharing
        // in this live conversation. Never attach a voice note this way.
        const api = recall.storage.locations.chat ? recall.cloud.notebook : undefined
        if (
          api &&
          available &&
          recall.sharing &&
          !recall.focus &&
          !explicit &&
          !wantsPlan &&
          canKeep(text, intent, quiet) &&
          !attached.length
        ) {
          const matches = await boundedReply(controller.signal, () => api.search(text, true), 5000).catch(
            () => [],
          )
          if (job.current !== controller || controller.signal.aborted) throw Error('cancelled')
          attached = matches
            .filter((item) => !item.call && memories.some((v) => v.at === item.at && v.text === item.text))
            .slice(0, 2)
            .map((item) => item.text)
        }
        const result = await boundedReply(
          controller.signal,
          (signal) =>
            agentReply(
              { who, level, language: language[0] },
              text,
              recentChat(messages),
              quiet,
              provider,
              signal,
              localTime(new Date()),
              wantsPlan,
              attached,
              prefs.dash ? 'dash' : prefs.lumi ? 'lumi' : undefined,
            ),
          35000,
        )
        if (job.current !== controller) return
        if (controller.signal.aborted) throw Error('cancelled')
        const action = quiet ? undefined : parseAction(result.action, Date.now())
        const reply = typeof result.reply === 'string' ? result.reply.trim() : ''
        if (unsafeReply(reply)) throw Error('guardrail')
        if (!reply && !action) throw Error('reply')
        answer = {
          mine: false,
          text: reply || (action ? actionLabel(action) : ''),
          remote: true,
          action,
          recalled: !!attached.length,
        }
      } catch (error) {
        if (job.current !== controller) return
        const cancelledByUser = cancelled.current === controller
        const reason = error instanceof Error ? error.message : ''
        const failure = chatFailure(
          cancelledByUser,
          controller.signal.aborted || reason === 'timeout',
          reason,
        )
        if (failure === 'access' || failure === 'network' || failure === 'timeout')
          disconnected(failure === 'access')
        setMessages((current) => current.filter((m) => m !== mine))
        if (fromDraft) write((current) => current || text)
        setMissed((prev) => [...prev.filter((m) => m.text !== text), { text, reason: failure }])
        return
      } finally {
        clearTimeout(timer)
        if (job.current === controller) {
          job.current = null
          wait(false)
        }
      }
    } else answer = offlineAnswer()
    function offlineAnswer(): Message {
      const side =
        forced ??
        (text === example(0) || intent === 'happy'
          ? 0
          : text === example(1) || ['sad', 'worry', 'tired', 'lonely', 'angry'].includes(intent)
            ? 1
            : intent === 'hi'
              ? 2
              : -1)
      return side >= 0 && !quiet
        ? { mine: false, text: side === 2 ? greeting : example(side, true), scene: side }
        : { mine: false, text: t(responseFor(intent, who, messages.length / 2, quiet)) }
    }
    const snippet = explicit || text
    if (
      available &&
      !requested &&
      !lastCall &&
      !wantsPlan &&
      !answer.action &&
      !resultText &&
      canKeep(snippet, intent, quiet) &&
      canKeep(text, intent, quiet)
    ) {
      mine.keepsake = snippet
      if (recall.book.auto && (!!explicit || isPersonal(text))) recall.keep(snippet)
    }
    if (available) recall.select(lastCall?.at)
    if (fromDraft) planMode(false)
    answer.motion = answer.action ? 5 : expression
    if (live && chatVisible && !wantsPlan && local?.type === 'tool' && answer.action === local)
      offerLookup(local)
    setMessages((current) => [...current.filter((m) => m !== mine), mine, answer])
    if (answer.remote && audible.current) void speakReply(answer.text, answer.motion, true)
    else if (prefs.sound && answer.scene !== undefined) speak(who, answer.scene, expression)
  }
  // Only a local proposal is shown after a call. Never store or send the
  // surrounding transcript as part of chat history or automatic memories.
  function offerCallAction(action: Action) {
    setMessages((old) => [
      ...old,
      { mine: true, text: t('Voice') },
      { mine: false, text: t('Your companion'), motion: 5, action },
    ])
  }
  function reviewRelated(task: Task, key: 'complete' | 'reschedule') {
    if (
      level < 5 ||
      restricted ||
      waiting ||
      listening ||
      job.current ||
      recall.related !== task ||
      !tasks.includes(task)
    )
      return
    const action = taskProposal(task, key)
    setMessages((old) => [
      ...old,
      { mine: true, text: t(tools[key][0]) },
      { mine: false, motion: 5, text: t('My day'), action },
    ])
    recall.select(undefined)
    planMode(false)
  }
  function prepareReminder(value: string) {
    if (level < 5 || waiting || listening || job.current || recall.focus?.text !== value) return
    propose(value, 0, t('Tomorrow morning'))
    recall.select(undefined)
    planMode(false)
  }
  function propose(value: string, minutes: number, label = t('Set a reminder')) {
    if (level < 5 || waiting || job.current || !value.trim()) return
    const now = Date.now()
    const action: Plan = {
      type: 'plan',
      id: 'run-' + now,
      steps: [{ title: value.slice(0, 110), due: dueTime(now, minutes) }],
    }
    setMessages((old) => [
      ...old,
      { mine: true, text: label + ' · ' + value.slice(0, 110) },
      { mine: false, motion: 5, text: t('My little plan'), action },
    ])
  }
  const choose = (i: number) => {
    if (!waiting) void send(t(moods[i]), [0, 5].includes(i) ? 0 : [2, 3, 4, 6].includes(i) ? 1 : -1)
  }
  return {
    offerCallAction,
    appContext,
    missedTurn,
    dismissTurn,
    editMissed,
    callExit,
    voiceExcerpt,
    setVoiceExcerpt,
    setCallExit,
    reviewRelated,
    prepareReminder,
    propose,
    planning,
    planMode,
    stopRun,
    closePlan,
    resolveTool,
    messages,
    photo,
    attachPhoto,
    photoError,
    photoNotice,
    sendPhoto,
    draft,
    write,
    listening,
    listen,
    ...connection,
    waiting,
    clearChat,
    send,
    choose,
  }
}
