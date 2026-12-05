import { useEffect } from 'react'
import Hub from './game/Hub'
import IslandScreen from './game/IslandScreen'
import { useGame } from './state/store'
import { AiPanel } from './ui/AiHelper'

export default function App() {
  const screen = useGame((s) => s.screen)
  const lang = useGame((s) => s.lang)
  const fade = useGame((s) => s.fade)
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang
  }, [lang])
  return (
    <>
      {screen === 'hub' ? <Hub /> : <IslandScreen />}
      <div className={'fade' + (fade ? ' on' : '')} />
      <AiPanel />
    </>
  )
}
