import {useLayoutEffect,useEffect} from 'react';
import {fitGame} from '../components/layout/gameViewport';
import {gameAudio} from '../services/audio/gameAudio';
import {AudioSettingsButton} from '../components/layout/AudioSettings';
import { MainMenu } from '../features/menu/components/MainMenu';
import { SessionScreen } from '../features/session/components/SessionScreen';
import {DevToolbox} from '../features/dev/components/DevToolbox';
import { useGameSession } from '../state/useGameSession';
export function App() {
  const session = useGameSession();
  const showDev=new URLSearchParams(window.location.search).get('dev')==='1';
  useLayoutEffect(()=>{const resize=()=>{const scale=fitGame(window.innerWidth,window.innerHeight),style=document.documentElement.style;style.setProperty('--game-scale',String(scale));style.setProperty('--game-width',390*scale+'px');style.setProperty('--game-height',390*16/9*scale+'px');};resize();window.addEventListener("resize",resize,true);return()=>window.removeEventListener("resize",resize,true);},[]);
  const skipMotion=session.devMode&&session.loaded.kind==='valid'&&session.loaded.save.run.devSettings?.skipAnimation===true;
  useLayoutEffect(()=>{document.documentElement.toggleAttribute('data-dev-skip-motion',skipMotion);return()=>document.documentElement.removeAttribute('data-dev-skip-motion');},[skipMotion]);
  const phase=session.screen==="game"&&session.loaded.kind==="valid"?(session.breachScene?.phase??session.loaded.save.run.phase):"menu";
  useEffect(()=>{gameAudio.setScene(phase);},[phase]);
  useEffect(()=>gameAudio.bind(),[]);
  return <div className="game-viewport" data-testid="game-viewport"><article className="game-shell" aria-label="末日便利商店灰盒原型">
    {session.error && <p className="error-message" role="alert">{session.error}</p>}
    {session.screen === 'game' && session.loaded.kind === 'valid'
      ? <SessionScreen key={session.devRevision} run={session.loaded.save.run} onAdvance={session.advance} onMenu={session.returnToMenu} notice={session.notice} buildNotice={session.buildNotice} onBuy={session.buy} onConfirmPurchase={session.confirmPurchase} onScan={session.scan} onPack={session.pack} onDeliver={session.deliver} onNegotiate={session.negotiateCustomer} onBuyBags={session.buyBags} onCheckout={session.checkout} onAcknowledge={session.acknowledgeCustomer} onProcess={session.process} onConstruct={session.construct} onDefense={session.defend} onPauseDefense={session.pauseDefense} onEnhancementOpen={session.setEnhancementBlocked} breachScene={session.breachScene} onBreachComplete={session.dismissBreachScene} combatSpeed={session.combatSpeed} onCombatSpeed={session.setCombatSpeed} combatStalled={session.combatStalled} onRetryCombat={session.retryCombat} />
      : <MainMenu loaded={session.loaded} onStart={session.startNew} onResume={session.resume} onTest={showDev?session.startTest:undefined} />}
    {!session.breachScene&&session.devMode&&session.screen==='game'&&session.loaded.kind==='valid'&&<><button className="dev-trigger" aria-label="開啟 DEV TOOLBOX（測試模式）" onClick={()=>session.setDevOpen(true)}>DEV · 測試</button>{session.devOpen&&<DevToolbox run={session.loaded.save.run} close={()=>session.setDevOpen(false)} preview={session.previewDev} apply={session.applyDev} restore={session.restoreDev} canUndo={session.canUndo} exit={session.returnToMenu} error={session.error}/>}</>}
    <footer>{phase!=="day"&&phase!=="morning"&&phase!=="dusk"&&phase!=="menu"&&<AudioSettingsButton/>}GDD V1.1 · 企劃 7/15 · DEV-08.3</footer>
  </article></div>;
}
