import {useState} from 'react';
import {Voucher} from '../../../components/layout/Voucher';
import type {DailyStatement} from '../../../domain/economy';
import type {Run} from '../../../domain/session';
import {Statement} from '../../economy/components/EconomyPanel';

function Operations({s}:{s:DailyStatement}){
 return s.customers===undefined?<p>舊紀錄：無詳細營業資料。</p>:<dl className="history-rows">
  <div><dt>接待顧客</dt><dd>{s.customers} / {s.expectedCustomers} 位</dd></div>
  <div><dt>成功交易</dt><dd>{s.transactions} 筆</dd></div>
  <div><dt>未接待顧客</dt><dd>{s.expectedCustomers!-s.customers} 位</dd></div>
  {(['非常滿意','滿意','普通','不滿意'] as const).map((label,i)=><div key={label}><dt>{label}</dt><dd>{[s.verySatisfied,s.satisfied,s.neutral,s.dissatisfied][i]} 位</dd></div>)}
 </dl>;
}
function Battle({s}:{s:DailyStatement}){
 return <><p>{s.defenseResult===undefined?'未保存防禦結果':s.defenseResult===1?'防禦成功':'防禦失敗'}</p>{s.battleAppeared===undefined?<p>無詳細戰績紀錄。</p>:<dl className="history-rows">
  <div><dt>擊殺 / 出現</dt><dd>{s.battleKilled} / {s.battleAppeared}</dd></div>
  <div><dt>擊殺率</dt><dd>{s.battleAppeared?Math.round(100*s.battleKilled!/s.battleAppeared)+'%':'—'}</dd></div>
  <div><dt>有效傷害</dt><dd>{s.battleDamageTenths!/10}</dd></div>
  <div><dt>受控制敵人</dt><dd>{s.battleControlled}</dd></div>
  <div><dt>夜間購買 / 合成</dt><dd>{s.battlePurchases} / {s.battleMerges}</dd></div>
  <div><dt>戰鬥時間</dt><dd>{(s.battleElapsed!/1000).toFixed(1)} 秒</dd></div>
  <div><dt>戰終大門耐久</dt><dd>{s.battleGateHp} / {s.battleGateMax}</dd></div>
  {s.battleGateRawCents!==undefined&&s.battleGateReducedCents!==undefined&&s.battleGateActualCents!==undefined&&<div><dt>門傷：原始 / 減傷後 / 實扣</dt><dd>{s.battleGateRawCents/100} / {s.battleGateReducedCents/100} / {s.battleGateActualCents/100}</dd></div>}
 </dl>}{s.storeRestoration!==undefined&&<p>店面修繕費 <Voucher amount={s.storeRestoration}/></p>}</>;
}
export function SurvivorHistory({run,onClose}:{run:Run;onClose:()=>void}){
 const [selected,setSelected]=useState<number|null>(null);
 const history=run.economy.history,day=history.find(s=>s.day===selected);
 const [tab,setTab]=useState<'operations'|'finance'|'battle'>('operations');
 return <section className="survivor-history-app" data-testid="survivor-history" aria-label="歷日經營紀錄">
  <header className="terminal-desktop-bar"><strong>SURVIVOR LOG</strong><button className="terminal-close" type="button" aria-label="關閉 SURVIVOR LOG" onClick={onClose}>×</button></header>
  <div className="history-subheader"><h2>{day?'DAY '+day.day+'｜每日紀錄':'歷日紀錄'}</h2>{day?<button type="button" className="history-back" onClick={()=>setSelected(null)}>返回列表</button>:<small>已結算 {history.length} 日</small>}</div>
  {day&&<div className="history-tabs" aria-label="紀錄分類">{([['operations','營業狀況'],['finance','收入支出'],['battle','戰報']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</div>}
  <div className="history-body" key={day?day.day+'-'+tab:'list'} tabIndex={0} data-testid="history-body">
   {day?<>{day.test&&<p>DEV 測試資料</p>}{tab==='operations'?<Operations s={day}/>:tab==='finance'?<><dl className="history-rows"><div><dt>總收入（含設備出售）</dt><dd><Voucher amount={day.sales+day.tips+(day.defenseSold??0)}/></dd></div><div><dt>總現金支出</dt><dd><Voucher amount={day.procurement+day.penalty+(day.equipment??0)+(day.construction??0)+(day.repairs??0)+(day.defensePurchased??0)+(day.bagPurchased??0)+(day.storeRestoration??0)}/></dd></div></dl><Statement s={day}/></>:<Battle s={day}/>}</>:<>
    {run.economy.legacyHistory&&<p>舊存檔的部分歷史未保存，不補造紀錄。</p>}
    {history.length===0&&<p>尚無已結算的歷日紀錄。完成每日結算後將自動保存。</p>}
    {[...history].reverse().map(s=><button type="button" key={s.day} className="history-day" data-testid={'history-day-'+s.day} onClick={()=>{setSelected(s.day);setTab('operations');}}><strong>DAY {s.day}{s.test?' · 測試':''}</strong><span>{s.defenseResult===undefined?'戰報未保存':s.defenseResult===1?'防禦成功':'防禦失敗'}</span><span>營業收入 <Voucher amount={s.sales+s.tips}/></span><span>期末 <Voucher amount={s.closingCash}/></span></button>)}
   </>}
  </div>
 </section>;
}
