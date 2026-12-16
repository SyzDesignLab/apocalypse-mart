import {Voucher} from '../../../components/layout/Voucher';
import {gateMax} from '../../../config/construction';
import {constructionOf} from '../../../domain/construction';
import type {Run} from '../../../domain/session';
import {StoreExterior} from './DeploymentArt';
export function BattleResultPanel({run,onContinue}:{run:Run;onContinue:()=>void}){
 const result=run.battleResult;if(!result)return null;
 const breached=result.outcome==='breached',b=constructionOf(run);
 return <section className="panel battle-result-panel" data-testid="battle-result" aria-label="夜間戰鬥結算">
 <h2>{breached?'防禦失敗':'防禦成功'}</h2><p>第 {run.day} 日・夜間戰鬥結算</p>
 <div className="battle-result-art"><StoreExterior/></div>
 {breached&&<p>商店遭到殭屍攻陷，需要進行店面修繕。</p>}
 <dl className="finance-rows"><div><dt>原持有物資券</dt><dd data-testid="battle-before"><Voucher amount={result.beforeCash}/></dd></div>{breached&&<div><dt>店面修繕費</dt><dd className="finance-negative" data-testid="battle-restoration"><Voucher amount={-result.repairCost}/></dd></div>}<div><dt>剩餘物資券</dt><dd data-testid="battle-after"><Voucher amount={run.money}/></dd></div></dl>
 {breached&&<div className="battle-recovered" data-testid="battle-recovered"><p>大門修繕完成：{b.gateHp} / {gateMax(b.gateLevel)}</p><progress value={b.gateHp} max={gateMax(b.gateLevel)} aria-label="修繕後大門耐久"/><p>庫存、設備及經營進度均已保留。</p></div>}
 <button className="action primary" onClick={onContinue}>進入每日結算</button>
 </section>;
}
