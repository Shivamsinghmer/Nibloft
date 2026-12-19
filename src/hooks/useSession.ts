import studioLines from '../../landing/src/duo-voice.json'
import { usePro } from './usePro'
import type { CallQuestion } from '../services/callQuestions'
import { callNotebook, openingFor, type CallNote } from '../services/callNotes'
import { bookKey } from '../services/recall'
import { permitted } from '../services/chatTools'
import { directReminder } from '../services/callActions'
import type { Action, Plan } from '../services/actions'
import { checkMessages, removeMonitor } from '../services/messageMonitor'
import { dailyChecks, configureChecks } from '../services/dailyChecks'
import { AppState } from 'react-native'
import { useBriefing } from './useBriefing'
import { useRecall } from './useRecall'
import { useAgentWork } from './useAgentWork'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { sessionReads } from '../services/sessionReads'
import { Alert } from '../services/dialogs'
import { AccessibilityInfo, BackHandler, Keyboard } from 'react-native'
import { initial, type Preferences, type Task } from '../model'
import { persist, restore } from '../services/storage'

import { createContext, useContext } from 'react'
import { getLanguage } from '../services/language'
import { useChat } from './useChat'
import { usePlanner } from './usePlanner'
import { useSpeech } from './useSpeech'
import { createReactionCycle } from '../three/homeReactions'

export function useSessionState() {
  const [nextHomeReaction] = useState(createReactionCycle)
  const [saved, save] = useState<Preferences>(initial),
    [tasks, setTasks] = useState<Task[]>([]),
    [loaded, load] = useState(false)
  const [step, next] = useState(0),
    [screen, route] = useState('home'),
    [panel, sheet] = useState(''),
    [reduce, motion] = useState(false)

  const [question, setQuestion] = useState<CallQuestion>()
  const [answering, setAnswering] = useState<CallQuestion>()
  const [asking, setAsking] = useState<CallQuestion>()
  const [calling, setCalling] = useState(false)
  const [typing, type] = useState(false)
  const [settingsPath, setSettingsPath] = useState<string[]>([])
  const [playing, setPlaying] = useState<number | null>(null)

  const allowSave = useRef(true)
  const [restricted, restrict] = useState(false)
  const { lang, level, who } = saved
  const pro = usePro(saved.ready && level >= 5 && !restricted)
  const dash = !!(pro && who === 0 && saved.dash)
  const lumi = !!(pro && who === 2 && saved.lumi)
  const prefs = useMemo(
    () => ({
      ...saved,
      lumi,
      dash,
      homeRooms: pro ? saved.homeRooms : saved.homeRooms?.map((id, i) => (id >= 3 ? i : id)),
    }),
    [saved, pro, lumi, dash],
  )
  const language = useMemo(() => {
    const base = getLanguage(lang, who)
    if (lang === 1) {
      const key = dash ? 'dash' : lumi ? 'lumi' : (['zippy', 'folio', 'inky'] as const)[who]
      return { ...base, name: dash ? 'Dash' : lumi ? 'Lumi' : base.name, greeting: studioLines[key].text }
    }
    if (dash)
      return {
        ...base,
        name: 'Dash',
        greeting: base.greeting.replace(/Zippy/gi, 'Dash'),
      }
    return lumi
      ? {
          ...base,
          name: 'Lumi',
          greeting: base.greeting.replace(/Inky/gi, 'Lumi'),
        }
      : base
  }, [lang, who, lumi, dash])
  const { t } = language
  const playback = useSpeech(prefs, language)
  const { stop, speak } = playback
  const recall = useRecall(restricted ? { ...prefs, ready: false } : prefs, t, tasks)
  const appReads = useRef<ReturnType<typeof sessionReads> | null>(null)
  const [chatRevision, restartChat] = useState(0)
  const chat = useChat(
    prefs,
    language,
    playback,
    () => {
      sheet('')
      route('chat')
    },
    screen === 'chat' && !calling,
    recall,
    tasks,
    restrictSession,
    restricted,
    (tool) => appReads.current?.offer(tool),
  )
  const { clearChat, disableLive, messages, draft } = chat
  const inCall = calling && chat.live && screen === 'chat' && level >= 5 && language.provider === 'Sarvam'
  useEffect(() => {
    if (!inCall && calling) setCalling(false)
  }, [inCall, calling])
  const notebook = useRef<ReturnType<typeof callNotebook> | null>(null)
  const [resumeAt, setResumeAt] = useState<number>()
  const [draftNote, stageNote] = useState<CallNote>()
  const scope = bookKey(prefs)
  useLayoutEffect(() => {
    if (screen !== 'chat' || !chat.live || !scope || restricted || chat.listening) return
    function foreground(state: string) {
      if (state === 'active') appReads.current ??= sessionReads()
      else {
        appReads.current?.end()
        appReads.current = null
      }
    }
    foreground(AppState.currentState)
    const sub = AppState.addEventListener('change', foreground)
    return () => {
      foreground('inactive')
      sub.remove()
    }
  }, [screen, inCall, scope, restricted, chat.live, chat.listening, chatRevision])
  const noteScope = useRef('')
  function beginCall(at?: number) {
    if (!scope || !chat.live || screen !== 'chat' || inCall) return
    const saved = at ? recall.findCall(at) : undefined
    const intro = saved ? openingFor(saved, lang) : undefined
    if (at && !intro) return
    chat.setCallExit(undefined)
    chat.setVoiceExcerpt(undefined)
    setResumeAt(at)
    recall.select(undefined)
    noteScope.current = scope
    notebook.current = recall.ready && !chat.listening ? callNotebook(language.match) : null
    stageNote(undefined)
    open('')
    setCalling(true)
  }
  useEffect(() => {
    if (inCall) return
    setResumeAt(undefined)
    const note = notebook.current?.finish()
    notebook.current = null
    if (!scope || scope !== noteScope.current || !recall.ready || !chat.live) {
      stageNote(undefined)
      return
    }
    if (!note) return
    if (recall.book.calls) {
      const at = recall.keepCall(note)
      if (at) recall.select(at)
    } else stageNote(note)
  }, [inCall, scope, chat.live, recall.ready])
  useEffect(() => {
    if (draftNote && !inCall && !panel && screen === 'chat' && scope === noteScope.current && chat.live)
      open('callNote')
  }, [draftNote, inCall, panel, screen, scope, chat.live])
  function restrictSession() {
    resetConversation()
    restrict(true)
    if (prefs.routine?.sources)
      update({ routine: { ...prefs.routine, sources: undefined, automation: undefined } })
    void removeMonitor().catch(() => {})
    void disableLive()
    setCalling(false)
    sheet('')
    Alert.alert(
      t('Live replies'),
      t(
        'Live chat is for adults. Your messages and recent conversation will be sent to the AI provider. Do not include personal details.',
      ),
    )
  }
  function resetConversation() {
    appReads.current?.end()
    restartChat((v) => v + 1)
    notebook.current?.discard()
    stageNote(undefined)
    clearChat()
  }
  const workspace = useAgentWork(
    prefs,
    chat.live,
    language.provider,
    language.language[0],
    t,
    tasks,
    setTasks,
  )
  const showAlerts = useRef(() => {})
  showAlerts.current = () => {
    if (level >= 5 && !restricted) open('alerts')
  }
  function showDay(brief: boolean, alerts?: boolean) {
    if (alerts) return showAlerts.current()
    go('day')
    if (brief) sheet('brief')
  }
  const planner = usePlanner(prefs, tasks, setTasks, allowSave, language, sheet, showDay, recall.plannerScope)
  const briefing = useBriefing(prefs, tasks, language, update, () => showDay(true))
  function update(delta: Partial<Preferences>) {
    if (delta.who !== undefined)
      delta = {
        ...delta,
        dash: delta.who === 0 && pro && delta.dash === true,
        lumi: delta.who === 2 && pro && delta.lumi === true,
      }
    save((v) => ({ ...v, ...delta }))
  }
  useEffect(() => {
    if (!loaded) return
    if (!prefs.ready || level < 5 || restricted) {
      void removeMonitor().catch(() => {})
      return
    }
    if (!chat.live) return
    const check = () => {
      if (AppState.currentState === 'active') void checkMessages().catch(() => {})
    }
    check()
    const timer = setInterval(check, 300000)
    const sub = AppState.addEventListener('change', check)
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [loaded, level, restricted, prefs.ready, chat.live])
  const granted = prefs.routine?.sources
  const minuteTick = Math.floor(briefing.now / 900000)
  useEffect(() => {
    if (!granted || !loaded || restricted || !chat.live || level < 5) return
    const check = () => {
      if (AppState.currentState === 'active') void dailyChecks('scheduled', granted).catch(() => {})
    }
    check()
    const subscription = AppState.addEventListener('change', check)
    return () => subscription.remove()
  }, [granted, loaded, restricted, chat.live, level, minuteTick])
  useEffect(() => {
    if (!loaded || (granted && !restricted && level >= 5)) return
    void configureChecks().catch(() => {})
  }, [loaded, granted, restricted, level])
  const [request, setRequest] = useState<Action>()
  const savingReminder = useRef(false)
  async function saveVoiceReminder(plan: Plan) {
    if (
      !inCall ||
      restricted ||
      chat.listening ||
      savingReminder.current ||
      planner.busy ||
      scope !== noteScope.current ||
      AppState.currentState !== 'active'
    )
      return
    const step = plan.steps[0]
    if (!directReminder(plan, Date.now())) {
      chat.offerCallAction({ ...plan, voiceReminder: false })
      return
    }
    if (
      tasks.some(
        (task) =>
          !task.done &&
          task.due &&
          task.name.toLowerCase() === step.title.toLowerCase() &&
          Math.abs(task.due - step.due!) < 30000,
      )
    ) {
      open('day')
      return
    }
    savingReminder.current = true
    try {
      const saved = await planner.approvePlan(plan, plan.steps)
      if (scope === noteScope.current)
        chat.offerCallAction(
          saved
            ? { ...plan, voiceReminder: true, status: 'saved', savedAt: Date.now() }
            : { ...plan, voiceReminder: false },
        )
    } finally {
      savingReminder.current = false
    }
  }
  function review(action: Action) {
    if (action.type === 'plan' && (action.status || level < 5)) return
    if (action.type === 'tool') {
      if (action.status || !permitted(action.key, level)) return
      if (action.key === 'live' && action.enabled === chat.liveEnabled) return open('settings')
      if (action.key === 'reschedule') {
        if (action.expectedName !== undefined) return open('request', action)
        if (!tasks.some((item) => item.id === action.taskId && !item.done)) return open('day')
        planner.select(action.taskId!)
        return open('reminder')
      }
      if (
        ['complete', 'remove', 'clear', 'audio', 'motion', 'remember', 'auto', 'disableRoutine'].includes(
          action.key,
        ) ||
        (action.key === 'live' && chat.liveEnabled)
      )
        return open('request', action)
      return open(action.key, action)
    }
    open(action.type === 'plan' ? 'review' : action.type === 'game' ? 'play' : action.type, action)
  }
  // Present each new proposal once. A dismissed sheet remains accessible in the chat.
  const seen = useRef(0)
  useEffect(() => {
    const added = messages.length > seen.current
    seen.current = messages.length
    const action = messages.at(-1)?.action
    if (added && action && screen === 'chat' && !panel && !planner.busy) review(action)
  }, [messages])
  function open(id: string, action?: Action) {
    if (
      restricted &&
      ['memory', 'storage', 'live', 'callStart', 'callNote', 'connected', 'alerts'].includes(id)
    ) {
      restrictSession()
      return
    }
    if (id === 'sound') {
      if (prefs.sound) stop()
      update({ sound: !prefs.sound })
      return
    }
    if (panel === 'callNote' && id !== 'callNote') stageNote(undefined)
    setSettingsPath((previous) => {
      if (!id || id === 'settings' || action || inCall) return []
      if (panel === 'settings') return ['settings']
      if (!previous.length) return []
      if (previous.includes(id)) return previous.slice(0, previous.indexOf(id))
      return [...previous, panel]
    })
    setRequest(action)
    if (id === 'brief' || id === 'routine') briefing.refresh()
    if (!id && (inCall || panel === 'brief' || panel === 'routine')) stop()
    Keyboard.dismiss()
    sheet(id)
  }
  function go(page: string) {
    if (screen === 'chat' && panel && ['day', 'study', 'play', 'game', 'pairs'].includes(page)) {
      open(page)
      return
    }
    if (inCall) setCalling(false)
    if (page !== 'game') setPlaying(null)
    Keyboard.dismiss()
    stop()
    sheet('')
    setSettingsPath([])
    route(page)
  }
  function change(delta: Partial<Preferences>) {
    if (delta.who !== undefined || delta.lang !== undefined || delta.level !== undefined) {
      setCalling(false)
      clearChat()
    }
    if (delta.level !== undefined) void removeMonitor().catch(() => {})
    if (delta.level !== undefined && prefs.routine?.sources)
      delta = { ...delta, routine: { ...prefs.routine, sources: undefined, automation: undefined } }
    update(delta)
    open('')
  }
  function changeProfile(delta: Partial<Preferences>, home = false) {
    if (
      delta.lang === lang ||
      delta.level === level ||
      (delta.who === who && !!delta.lumi === lumi && !!delta.dash === dash)
    ) {
      open('')
      return
    }
    const apply = () => {
      change(delta)
      if (home && screen !== 'chat') go('home')
    }
    if (!inCall && !messages.length && !draft.trim() && !chat.missedTurn) {
      apply()
      return
    }
    Alert.alert(t('End this chat?'), t('Clear conversation'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Change'), onPress: apply },
    ])
  }
  function close() {
    if (panel) {
      open('')
      return true
    }
    if (inCall) {
      setCalling(false)
      return true
    }
    if (!prefs.ready) {
      if (step) {
        next(step - 1)
        return true
      }
      return false
    }
    if (screen === 'home' && prefs.setup) {
      update({ setup: undefined })
      return true
    }
    if (screen !== 'home') {
      go(screen === 'game' || screen === 'pairs' ? 'play' : 'home')
      return true
    }
    return false
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', close)
    return () => handler.remove()
  })
  useEffect(() => {
    let alive = true

    restore()
      .then((data) => {
        if (!alive) return
        save(data.prefs)
        setTasks(data.tasks)
      })
      .catch(() => {
        allowSave.current = false
        Alert.alert('Nibloft', 'Could not load saved settings. Restart the app before saving changes.')
      })
      .finally(() => load(true))
    AccessibilityInfo.isReduceMotionEnabled().then(motion)
    const rm = AccessibilityInfo.addEventListener('reduceMotionChanged', motion)
    const a = Keyboard.addListener('keyboardDidShow', () => type(true)),
      b = Keyboard.addListener('keyboardDidHide', () => type(false))
    return () => {
      alive = false
      rm.remove()
      a.remove()
      b.remove()
    }
  }, [])
  useEffect(() => {
    if (loaded && allowSave.current)
      persist(saved, tasks).catch(() => Alert.alert(t('Could not save changes.')))
  }, [loaded, saved, tasks])
  const flow = {
    prefs,
    update,
    open,
    speak: (i: number, x: number) => {
      if (prefs.sound) speak(i, x)
    },
  }
  return {
    prefs,
    nextHomeReaction,
    pro,
    loaded,
    restricted,
    tasks,
    step,
    next,
    screen,
    panel,
    settingsBack: panel && !request && !inCall ? settingsPath.at(-1) : undefined,
    inCall,
    setCalling,
    request,
    review,
    reduce,
    typing,
    lang,
    level,
    who,
    playing,
    setPlaying,

    flow,
    update,
    open,
    go,
    changeProfile,
    ...language,
    ...playback,
    ...chat,
    appReads,
    offerCallAction(action: Action) {
      if (action.type === 'tool') appReads.current?.offer(action)
      chat.offerCallAction(action)
    },
    disableLive: async () => {
      if (prefs.routine?.sources)
        update({ routine: { ...prefs.routine, sources: undefined, automation: undefined } })
      await removeMonitor().catch(() => {})
      await disableLive()
    },
    clearChat: resetConversation,
    beginCall,
    saveVoiceReminder,
    question,
    setQuestion,
    answering,
    setAnswering,
    asking,
    setAsking,
    restrictSession,
    notebook,
    resumeAt,
    draftNote,
    ...planner,
    ...workspace,
    recall,
    briefing,
    resumeMemory: (at: number, shareOnce = false) => {
      recall.select(at, shareOnce)
      recall.dismiss()
      chat.listen(false)
      chat.planMode(false)
      go('chat')
    },
  }
}
export const SessionContext = createContext<ReturnType<typeof useSessionState> | null>(null)
export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionContext is missing')
  return session
}
