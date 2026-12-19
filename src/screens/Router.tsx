import React from 'react'
import { SectionPage } from '../components/Navigation'
import { Home } from './Home'
import { Intro } from './Onboarding'
import { Playground } from './Playground'
import { Study } from './Study'

import { useSession } from '../hooks/useSession'
import { games } from '../model'
import { Chat } from './Chat'
import { Setup } from './Setup'
import { Pairs } from './Pairs'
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
  if (screen === 'home' && prefs.setup) return <Setup />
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
  if (screen === 'pairs') return <Pairs />
  if (screen === 'game') return <Playground who={playing ?? who} copy={words} exit={() => go('play')} />
  return (
    <SectionPage
      title={t(screen === 'day' ? 'My day' : screen === 'play' ? 'Play' : 'Study')}
      settings={() => open('settings')}
    >
      {screen === 'day' ? (
        <Planner />
      ) : screen === 'play' ? (
        <Games />
      ) : (
        <Study prefs={prefs} update={update} />
      )}
    </SectionPage>
  )
}
