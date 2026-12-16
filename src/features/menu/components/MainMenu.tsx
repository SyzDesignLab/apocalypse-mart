import {AudioSettingsButton} from '../../../components/layout/AudioSettings';
import { gameConfig } from '../../../config/game';
import { PHASES } from '../../../domain/session';
import type { ReadResult } from '../../../services/storage/gameSave';
type Props = { loaded: ReadResult; onStart: () => void; onResume: () => void };
export function MainMenu({ loaded, onStart, onResume }: Props) {
  return <section className="menu panel" aria-label="主選單">
    <p className="eyebrow">APOCALYPSE MART · DEV-08</p><h1>末日便利商店</h1><p>世界已經崩壞，但生活仍要繼續。</p>
    <div className="menu-summary">
      {loaded.kind === 'valid' ? <><strong>本機存檔</strong><p>第 {loaded.save.run.day} 日 · {gameConfig.phases[PHASES.indexOf(loaded.save.run.phase)]}{loaded.save.run.finished ? loaded.save.run.economy.outcome==='bankrupt'?' · 破產':' · 財務流程結束' : ''}</p></> : loaded.kind === 'empty' ? <p>尚無遊戲存檔</p> : <p role="alert">{loaded.reason} 原始存檔未被修改。</p>}
    </div>
    <button className="action primary" onClick={onResume} disabled={loaded.kind !== 'valid'}>繼續遊戲</button>
    <AudioSettingsButton/><button className="action" onClick={onStart} disabled={loaded.kind === 'unavailable'}>開始新遊戲</button>
    <p className="muted small">本批加入防禦設備交易原型；戰鬥尚未實作。資料保存在目前瀏覽器，清除網站資料會遺失進度；請勿同時操作多個分頁。</p>
  </section>;
}
