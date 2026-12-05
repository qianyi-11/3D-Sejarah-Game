import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { useGame } from './state/store'
import { rt } from './game/runtime'
import { buildInteractables } from './game/story'

// Handy in the browser console while developing: __game.useGame.getState()
if (import.meta.env.DEV) Object.assign(window, { __game: { useGame, rt, buildInteractables } })

createRoot(document.getElementById('root')!).render(<App />)
