import { GameHeader } from '../components/layout/GameHeader';
import { PhaseTimeline } from '../components/layout/PhaseTimeline';
import { StoreGreybox } from '../features/store/components/StoreGreybox';
import { gameConfig } from '../config/game';

export function App() {
  return (
    <article className="game-shell" aria-label="末日便利商店灰盒原型">
      <GameHeader day={1} chapterDays={gameConfig.chapterDays} money={gameConfig.initialMoney} currency={gameConfig.currency} />
      <PhaseTimeline phases={gameConfig.phases} activeIndex={0} />
      <StoreGreybox />
      <section className="panel">
        <h2>清晨｜準備營業</h2>
        <p>目前僅為版面與技術入口，尚不能採購、結帳或進行戰鬥。</p>
        <p className="muted">下一批：DEV-01 狀態管理與本機存檔。</p>
      </section>
      <footer>GDD V1.0 · 企劃 6/15 · React 灰盒原型</footer>
    </article>
  );
}
