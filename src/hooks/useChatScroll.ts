import { useLayoutEffect, useRef, useState } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native'
import type { Message } from '../model'
import { nearLatest } from '../services/motion'
import { useTheme } from '../theme'

type Event = NativeSyntheticEvent<NativeScrollEvent>

export function useChatScroll(messages: Message[]) {
  const { still } = useTheme()
  const log = useRef<ScrollView>(null)
  const following = useRef(true)
  const dragging = useRef(false)
  const first = useRef(true)
  const previousCount = useRef(messages.length)
  const [away, show] = useState(false)

  function follow(next: boolean) {
    if (next === following.current) return
    following.current = next
    show(!next)
  }
  function latest() {
    dragging.current = false
    follow(true)
    log.current?.scrollToEnd({ animated: !still })
  }
  // Sending is an explicit request to return to the conversation.
  // An incoming reply or an expanding result alone should never move a reader.
  useLayoutEffect(() => {
    if (!messages.length || messages.slice(previousCount.current).some((m) => m.mine)) {
      dragging.current = false
      follow(true)
    }
    previousCount.current = messages.length
  }, [messages])
  function track({ nativeEvent: e }: Event) {
    if (!messages.length) return
    follow(nearLatest(e.contentSize.height, e.layoutMeasurement.height, e.contentOffset.y))
  }
  return {
    log,
    away: away && messages.length > 0,
    latest,
    events: {
      onScrollBeginDrag: (e: Event) => {
        dragging.current = true
        track(e)
      },
      onScrollEndDrag: (e: Event) => {
        dragging.current = false
        track(e)
      },
      onMomentumScrollEnd: track,
      onLayout: () => {
        if (messages.length && following.current && !dragging.current)
          log.current?.scrollToEnd({ animated: false })
      },
      onContentSizeChange: () => {
        if (messages.length && following.current && !dragging.current)
          log.current?.scrollToEnd({ animated: !first.current && !still })
        first.current = false
      },
    },
  }
}
