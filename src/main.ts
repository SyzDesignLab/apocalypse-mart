import './style.css';
import { gameConfig } from './config/game';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app root');
const phases = gameConfig.phases.map((phase, index) =>
  '<li' + (index === 0 ? ' aria-current="step"' : '') + '>' + phase + '</li>'
).join('');

root.innerHTML = `
  <article class="game-shell" aria-label="末日便利商店灰盒原型">
    <header>
      <p class="eyebrow">APOCALYPSE MART · DEV-00</p>
      <h1>末日便利商店</h1>
      <p class="muted">世界已經崩壞，但生活仍要繼續。</p>
      <div class="status">
        <span>第 1 / ${gameConfig.chapterDays} 日</span>
        <span>${gameConfig.currency}${gameConfig.initialMoney}（暫定）</span>
      </div>
    </header>
    <ol class="phases" aria-label="每日階段">${phases}</ol>
    <section class="scene" aria-label="商店畫面占位">
      <p class="eyebrow">GREYBOX / 商店場景占位</p>
      <div class="shelves" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="counter" aria-hidden="true">收銀台占位</div>
      <p>遊戲畫面尚未實作</p>
    </section>
    <section class="panel">
      <h2>清晨｜準備營業</h2>
      <p>目前僅為版面與技術入口，尚不能採購、結帳或進行戰鬥。</p>
      <p class="muted">下一批：DEV-01 狀態管理與本機存檔。</p>
    </section>
    <footer>GDD V1.0 · 企劃 6/15 · 灰盒原型</footer>
  </article>`;
