import React from 'react'
import { ScrollView } from 'react-native'
import { Header } from '../components/Navigation'
import { styles as s } from '../ui'
import { Home } from './Home'
import { Intro } from './Onboarding'
import { Playground } from './Playground'
import { Study } from './Study'

import { useSession } from '../hooks/useSession'
import { games } from '../model'
import { Chat } from './Chat'
import { Games } from './Games'
import { Planner } from './Planner'
export function Router() {
  const {
    flow,
    prefs,
    step,
    next,
    screen,
    who,
    playing,
    notes,
    setNotes,
    update,
    open,
    go,
    t,
    words,
    greeting,
    speak,
    say,
    choose,
  } = useSession()

  if (!prefs.ready) return <Intro {...flow} step={step} next={next} />
  if (screen === 'home')
    return (
      <Home
        {...flow}
        talk={say}
        go={go}
        greeting={greeting}
        speak={speak}
        game={words[games[who]]}
        choose={choose}
      />
    )
  if (screen === 'chat') return <Chat />
  if (screen === 'game') return <Playground who={playing ?? who} copy={words} exit={() => go('play')} />
  return (
    <>
      <Header
        title={t(screen === 'day' ? 'My day' : screen === 'play' ? 'Play' : 'Study')}
        settings={() => open('settings')}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.wrap, { gap: 13, paddingBottom: 26 }]}
      >
        {screen === 'day' ? (
          <Planner />
        ) : screen === 'play' ? (
          <Games />
        ) : (
          <Study
            prefs={prefs}
            update={update}
            notes={notes}
            writeNote={(id, value) => setNotes((prev) => ({ ...prev, [id]: value }))}
          />
        )}
      </ScrollView>
    </>
  )
}
