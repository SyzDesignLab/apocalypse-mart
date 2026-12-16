import { MainMenu } from '../features/menu/components/MainMenu';
import { SessionScreen } from '../features/session/components/SessionScreen';
import { useGameSession } from '../state/useGameSession';
export function App() {
  const session = useGameSession();
  return <article className="game-shell" aria-label="末日便利商店灰盒原型">
    {session.error && <p className="error-message" role="alert">{session.error}</p>}
    {session.screen === 'game' && session.loaded.kind === 'valid'
      ? <SessionScreen run={session.loaded.save.run} onAdvance={session.advance} onMenu={session.returnToMenu} notice={session.notice} buildNotice={session.buildNotice} onBuy={session.buy} onConfirmPurchase={session.confirmPurchase} onScan={session.scan} onPack={session.pack} onDeliver={session.deliver} onNegotiate={session.negotiateCustomer} onBuyBags={session.buyBags} onCheckout={session.checkout} onAcknowledge={session.acknowledgeCustomer} onProcess={session.process} onConstruct={session.construct} onDefense={session.defend} onPauseDefense={session.pauseDefense} onTestBreach={session.testBreach} />
      : <MainMenu loaded={session.loaded} onStart={session.startNew} onResume={session.resume} />}
    <footer>GDD V1.1 · 企劃 7/15 · DEV-08.3</footer>
  </article>;
}
