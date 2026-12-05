import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { useGame } from './state/store'
import { rt } from './game/runtime'
import { buildInteractables } from './game/story'
import * as cinematics from './game/cinematics'

// Handy in the browser console while developing: __game.useGame.getState()
if (import.meta.env.DEV) Object.assign(window, { __game: { useGame, rt, buildInteractables, cinematics } })

// Opening the game with ?demo=briggs in the address starts a fresh run at the New Village gate,
// about a minute's play from the scene that introduces Sir Harold Briggs. Like any restart, it
// clears the run in progress: XP, checkpoint, history cards and the Characters archive.
if (new URLSearchParams(location.search).get('demo') === 'briggs') {
  const g = useGame.getState()
  g.enterIsland(true)
  g.setStep('v_arrive')
}

createRoot(document.getElementById('root')!).render(<App />)
