import {useState} from 'react';
import {combatTotals,zombieCatalog} from '../../../domain/nightCombat';
import {defenseSpec,deploymentCatalog} from '../../../data/defense';
import {Voucher} from '../../../components/layout/Voucher';
import {gateMax} from '../../../config/construction';
import {constructionOf} from '../../../domain/construction';
import type {Run} from '../../../domain/session';
import {StoreExterior} from './DeploymentArt';
import {BreachScreen} from './BreachScreen';
export function BattleResultPanel({run,onContinue}:{run:Run;onContinue:()=>void}){
 const [skip,setSkip]=useState(false);
 const [showReport,setShowReport]=useState(false);
 const result=run.battleResult;if(!result)return null;
 const totals=result.stats?combatTotals(result.stats):null;
 const breached=result.outcome==='breached',b=constructionOf(run);
 if(breached&&!showReport)return <BreachScreen run={run} onReport={()=>setShowReport(true)}/>;
 const damageTypes=[...new Set([...deploymentCatalog.map(d=>d.type),...Object.keys(result.stats?.damage??{})])];
 return <section className={'panel battle-result-panel report-full'+(breached?' report-breached':'')+(skip?' report-skip':'')} data-testid="battle-result" aria-label="夜間戰鬥結算">
 <header className="report-header"><small>DEFENSE REPORT</small><h2>{breached?'防禦失敗':'防禦成功'}</h2><p>DAY {result.day} ・夜間戰鬥結算{result.test?' · 測試戰報':''}</p></header><div className="report-scroll">
 <div className="battle-result-art"><StoreExterior/></div>
 {breached&&<p>商店遭到殭屍攻陷，需要進行店面修繕。</p>}
 {totals&&result.stats?<><div className="report-kills"><span>總擊殺</span><strong data-testid="combat-kills">{totals.killed}</strong><span>擊殺率 {totals.killRate===null?'—':Math.round(totals.killRate*100)+'%'}</span></div><h3>殭屍戰績（擊殺 / 出現）</h3><div className="report-types">{zombieCatalog.filter(z=>result.model===2||z.id==="walker"||z.id==="runner"||z.id==="brute").map(z=><div key={z.id}><span>{result.model===2?z.name:z.id==="runner"?"快速殭屍":z.id==="brute"?"重型殭屍":z.name}</span><strong data-testid={'combat-killed-'+z.id}>{result.stats!.killed[z.id]??0} / {result.stats!.appeared[z.id]??0}</strong></div>)}</div><h3>防禦設備表現</h3><div className="report-types"><div><span>有效傷害</span><strong>{totals.damage}</strong></div>{damageTypes.map(type=>{const damage=result.stats!.damage[type]??0;return <div key={type}><span>{defenseSpec(type)?.name??type}</span><strong data-testid={'combat-damage-'+type}>{damage} ・{totals.damage?Math.round(damage/totals.damage*100):0}%{result.stats?.killsByTower?` ・擊殺 ${result.stats.killsByTower[type]??0}`:''}</strong></div>;})}<div><span>受控制敵人</span><strong>{result.stats.controlled.length}</strong></div><div><span>夜間購買 / 合成</span><strong>{result.stats.purchases} / {result.stats.merges}</strong></div><div><span>戰鬥時間</span><strong>{((result.elapsed??0)/1000).toFixed(1)} 秒</strong></div><div><span>戰終大門耐久</span><strong>{result.endGateHp} / {gateMax(b.gateLevel)}</strong></div>{result.stats.gateDamage&&<div data-testid="battle-gate-damage"><span>門傷：原始 / 減傷後 / 實扣</span><strong>{result.stats.gateDamage.rawCents/100} / {result.stats.gateDamage.afterReductionCents/100} / {result.stats.gateDamage.actualCents/100}</strong></div>}</div></>:<p>舊戰鬥存檔：無詳細戰績紀錄。</p>}
 <dl className="finance-rows"><div><dt>原持有物資券</dt><dd data-testid="battle-before"><Voucher amount={result.beforeCash}/></dd></div>{breached&&<div><dt>店面修繕費</dt><dd className="finance-negative" data-testid="battle-restoration"><Voucher amount={-result.repairCost}/></dd></div>}<div><dt>剩餘物資券</dt><dd data-testid="battle-after"><Voucher amount={run.money}/></dd></div></dl>
 {breached&&<div className="battle-recovered" data-testid="battle-recovered"><p>大門修繕完成：{b.gateHp} / {gateMax(b.gateLevel)}</p><progress value={b.gateHp} max={gateMax(b.gateLevel)} aria-label="修繕後大門耐久"/><p>庫存、設備及經營進度均已保留。</p></div>}
 </div><div className="report-actions">{!skip&&<button className="action report-skip-button" onClick={()=>setSkip(true)}>跳過動畫</button>}<button className="action primary" onClick={onContinue}>進入每日結算</button></div>
 </section>;
}
