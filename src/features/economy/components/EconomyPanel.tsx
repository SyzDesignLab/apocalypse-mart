import {dailyStatement,debtStreak,outcomeFor,type DailyStatement} from '../../../domain/economy';
import {gameConfig} from '../../../config/game';
import type {Run} from '../../../domain/session';
import './economy.css';
function Statement({s,current=false}:{s:DailyStatement;current?:boolean}){
 const rows:[string,number][]=[['期初現金（推算）',s.openingCash],['進貨支出',-s.procurement],['營業實收',s.sales+s.tips],['錯誤交易罰款',-s.penalty],['現金淨變動',s.cashChange],['目前現金',s.closingCash],['移出商品成本',-s.cost],['超預算少收（已反映在實收）',s.discount],['營業損益（含罰款）',s.profit]];
 return <dl className="finance-rows">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd className={value<0?'finance-negative':undefined} data-testid={current?(label==='現金淨變動'?'cash-change':label==='營業損益（含罰款）'?'daily-profit':undefined):undefined}>{label==='現金淨變動'?(value>0?'+'+value:String(value)):gameConfig.currency+value}</dd></div>)}</dl>;
}
export function DebtStatus({run}:{run:Run}){
 const count=debtStreak(run.economy.history);
 return <p className={run.money<0?'finance-negative small':'muted small'} data-testid="debt-status">已結算連續負債 {count} / {gameConfig.bankruptcyDays} 日{run.money<0?'｜目前負債 $'+Math.abs(run.money):'｜目前資金非負'}</p>;
}
export function EconomyPanel({run}:{run:Run}){
 const last=run.economy.history.at(-1);
 const s=run.finished?last:dailyStatement(run);
 const prediction=s?outcomeFor(s):null;
 return <section className="panel finance-panel" aria-label="財務結算">
  <h2>{run.phase==='midnight'?'每日財務結算':'今日財務摘要'}</h2>
  {run.economy.legacyHistory&&<p className="small muted">舊存檔：歷史結算缺失，從第 {run.economy.firstDay} 日起記錄；不補造過去帳目。</p>}
  {s&&<><Statement s={s} current/><p className="small">進貨已扣款，成本只用於計算損益；確認結算不再次扣款。</p>
  {run.phase==='midnight'&&!run.finished&&<p data-testid="settlement-debt" className={s.debtDays?'finance-negative':undefined}>本次確認後連續負債 {s.debtDays} / {gameConfig.bankruptcyDays} 日{prediction==='bankrupt'?'｜將判定破產':prediction==='financialComplete'?'｜財務條件達標':''}</p>}</>}
  <EconomyHistory run={run}/>
 </section>;
}

export function EconomyHistory({run}:{run:Run}){return <>{run.economy.history.length>0&&<details><summary>歷日結算（{run.economy.history.length} 日）</summary>{run.economy.history.map(d=><div className="finance-history" key={d.day}><h3>第 {d.day} 日</h3><Statement s={d}/><p className="small">連續負債 {d.debtDays} 日</p></div>)}</details>}</>;}
+value}</dd></div>)}</dl>;
}
export function DebtStatus({run}:{run:Run}){
 const count=debtStreak(run.economy.history);
 return <p className={run.money<0?'finance-negative small':'muted small'} data-testid="debt-status">已結算連續負債 {count} / {gameConfig.bankruptcyDays} 日{run.money<0?'｜目前負債 $'+Math.abs(run.money):'｜目前資金非負'}</p>;
}
export function EconomyPanel({run}:{run:Run}){
 const last=run.economy.history.at(-1);
 const s=run.finished?last:dailyStatement(run);
 const prediction=s?outcomeFor(s):null;
 return <section className="panel finance-panel" aria-label="財務結算">
  <h2>{run.phase==='midnight'?'每日財務結算':'今日財務摘要'}</h2>
  {run.economy.legacyHistory&&<p className="small muted">舊存檔：歷史結算缺失，從第 {run.economy.firstDay} 日起記錄；不補造過去帳目。</p>}
  {s&&<><Statement s={s} current/><p className="small">進貨已扣款，成本只用於計算損益；確認結算不再次扣款。</p>
  {run.phase==='midnight'&&!run.finished&&<p data-testid="settlement-debt" className={s.debtDays?'finance-negative':undefined}>本次確認後連續負債 {s.debtDays} / {gameConfig.bankruptcyDays} 日{prediction==='bankrupt'?'｜將判定破產':prediction==='financialComplete'?'｜財務條件達標':''}</p>}</>}
  <EconomyHistory run={run}/>
 </section>;
}

export function EconomyHistory({run}:{run:Run}){return <>{run.economy.history.length>0&&<details><summary>歷日結算（{run.economy.history.length} 日）</summary>{run.economy.history.map(d=><div className="finance-history" key={d.day}><h3>第 {d.day} 日</h3><Statement s={d}/><p className="small">連續負債 {d.debtDays} 日</p></div>)}</details>}</>;}
