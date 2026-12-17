import {useState} from 'react';
import {Voucher} from '../../../components/layout/Voucher';
import {dailyStatement} from '../../../domain/economy';
import {totals} from '../../../domain/checkout';
import type {Run} from '../../../domain/session';
import {DebtStatus,EconomyPanel} from './EconomyPanel';
import './dailySummary.css';
export function DailySummary({run,onAdvance}:{run:Run;onAdvance:()=>void}){
 const [expanded,setExpanded]=useState(false);
 const s=dailyStatement(run),transactions=totals(run.trading).transactions;
 return <section className="daily-summary" role="dialog" aria-modal="true" aria-label="每日經營總結" data-testid="daily-summary">
 <header className="report-header"><small>SURVIVOR LOG</small><h2>每日經營總結</h2><span>DAY {run.day} ・12:00 AM{run.devTest?' · 測試資料':''}</span></header>
 <div className="daily-scroll"><div className="daily-balance"><span>目前持有物資券</span><strong><Voucher amount={run.money}/></strong></div>
 <div className="report-types"><div><span>物資券淨變動</span><strong className={s.cashChange<0?'finance-negative':undefined}><Voucher amount={s.cashChange>0?'+'+s.cashChange:s.cashChange}/></strong></div><div><span>成功交易</span><strong>{transactions} 筆</strong></div><div><span>夜間防禦</span><strong>{run.battleResult?run.battleResult.outcome==='defended'?'成功':'失敗':'無紀錄'}</strong></div><div><span>營業損益</span><strong><Voucher amount={s.profit}/></strong></div></div>
 <DebtStatus run={run}/><button className="action" aria-expanded={expanded} aria-controls="daily-finance" onClick={()=>setExpanded(x=>!x)}>{expanded?'收合完整財務':'查看完整財務'}</button>
 {expanded&&<div id="daily-finance"><EconomyPanel run={run}/></div>}</div>
 <button className="action primary" onClick={onAdvance}>開啟新的一天</button>
 </section>;
}
