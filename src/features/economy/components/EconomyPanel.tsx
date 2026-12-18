import {Voucher} from '../../../components/layout/Voucher';
import {dailyStatement,debtStreak,outcomeFor,type DailyStatement} from '../../../domain/economy';
import {gameConfig} from '../../../config/game';
import type {Run} from '../../../domain/session';
import './economy.css';
export function Statement({s,current=false}:{s:DailyStatement;current?:boolean}){
 const rows:[string,number][]=[['期初物資券（推算）',s.openingCash],['進貨支出',-s.procurement],...(s.bagPurchased?[['紙袋進貨支出',-s.bagPurchased] as [string,number]]:[]),...(s.equipment?[['設備支出',-s.equipment] as [string,number]]:[]),...(s.construction?[['建設支出',-s.construction] as [string,number]]:[]),...(s.repairs?[['維修支出',-s.repairs] as [string,number]]:[]),...(s.storeRestoration!==undefined?[['店面修繕費',-s.storeRestoration] as [string,number]]:[]),...(s.defensePurchased?[['防禦設備支出',-s.defensePurchased] as [string,number]]:[]),...(s.defenseSold?[['防禦設備出售',s.defenseSold] as [string,number]]:[]),['商品及紙袋收入',s.sales-(s.processingFees??0)],...(s.processingFees?[['加工費收入',s.processingFees] as [string,number]]:[]),...(s.tips?[['小費收入',s.tips] as [string,number]]:[]),['營業實收',s.sales+s.tips],...(s.penalty?[['歷史錯誤交易罰款',-s.penalty] as [string,number]]:[]),['物資券淨變動',s.cashChange],...(s.testCashAdjustment?[['測試資金調整（非營收／支出）',s.testCashAdjustment] as [string,number]]:[]),['目前物資券',s.closingCash],['移出商品成本',-s.cost],...(s.waste?[['加工品報廢成本',-s.waste] as [string,number]]:[]),...(s.discount?[['歷史超預算少收（已反映在實收）',s.discount] as [string,number]]:[]),['營業損益',s.profit]];
 return <dl className="finance-rows">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd className={value<0?'finance-negative':undefined} data-testid={current?(label==='物資券淨變動'?'cash-change':label==='營業損益'?'daily-profit':undefined):undefined}><Voucher amount={label==='物資券淨變動'&&value>0?'+'+value:value}/></dd></div>)}</dl>;
}
export function DebtStatus({run}:{run:Run}){
 const count=debtStreak(run.economy.history);
 return <p className={run.money<0?'finance-negative small':'muted small'} data-testid="debt-status">{run.devTest?'測試資料 · ':''}已結算連續負債 {count} / {gameConfig.bankruptcyDays} 日{run.money<0?'｜目前負債 物資券 '+Math.abs(run.money):'｜目前資金非負'}</p>;
}
export function EconomyPanel({run}:{run:Run}){
 const last=run.economy.history.at(-1);
 const s=run.finished?last:dailyStatement(run);
 const prediction=s?outcomeFor(s):null;
 return <section className="panel finance-panel" aria-label="財務結算">
  <h2>{run.phase==='midnight'?'每日財務結算':'今日財務摘要'}</h2>
  {run.devTest&&<p className="small muted">DEV 測試結算 · 不列入正式存檔</p>}{run.economy.legacyHistory&&!run.devTest&&<p className="small muted">舊存檔：歷史結算缺失，從第 {run.economy.firstDay} 日起記錄；不補造過去帳目。</p>}
  {s&&<>{s.defenseResult!==undefined&&<p data-testid="daily-defense-result">夜間防禦：{s.defenseResult?'成功':'失敗'}</p>}<Statement s={s} current/><p className="small">進貨已扣款，成本只用於計算損益；確認結算不再次扣款。</p>
  {run.phase==='midnight'&&!run.finished&&<p data-testid="settlement-debt" className={s.debtDays?'finance-negative':undefined}>本次確認後連續負債 {s.debtDays} / {gameConfig.bankruptcyDays} 日{prediction==='bankrupt'?'｜將判定破產':''}</p>}</>}
  <EconomyHistory run={run}/>
 </section>;
}

export function EconomyHistory({run}:{run:Run}){return <>{run.economy.history.length>0&&<details><summary>歷日結算（{run.economy.history.length} 日）</summary>{run.economy.history.map(d=><div className="finance-history" key={d.day}><h3>第 {d.day} 日{d.test?' · 測試資料':''}</h3>{d.defenseResult!==undefined&&<p>夜間防禦：{d.defenseResult?'成功':'失敗'}</p>}<Statement s={d}/><p className="small">連續負債 {d.debtDays} 日</p></div>)}</details>}</>;}
