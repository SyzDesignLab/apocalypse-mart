import {useEffect,useState} from 'react';
import {Voucher} from '../../../components/layout/Voucher';
import {DebtStatus} from '../../economy/components/EconomyPanel';
import {budgetDiscount,cashPenalty,checkoutName,processingFees,ratings,reaction,totals} from '../../../domain/checkout';
import type {Run} from '../../../domain/session';

const countDuration=1600;
// Display only: all money has already been committed by the transaction action.
export function survivorSummary(run:Run){
 const t=totals(run.trading),fees=processingFees(run.trading);
 return {...t,fees,goods:t.revenue-t.tip-fees,opening:run.money-t.revenue+t.penalty,closing:run.money,customers:run.trading.index,ratings:ratings.map(r=>run.trading.receipts.filter(receipt=>receipt.rating===r).length)};
}
function Balance({opening,revenue,penalty,closing}:{opening:number;revenue:number;penalty:number;closing:number}){
 const [amount,setAmount]=useState(revenue>0?opening:closing);
 const [animate,setAnimate]=useState(false);
 useEffect(()=>{
  if(revenue<=0||window.matchMedia('(prefers-reduced-motion: reduce)').matches){setAmount(closing);setAnimate(false);return;}
  setAmount(opening);setAnimate(true);
  let frame=0;const start=performance.now(),duration=countDuration+(penalty?300:0);
  const tick=(now:number)=>{
   const elapsed=Math.max(0,now-start),p=Math.min(1,elapsed/countDuration);
   const loss=penalty*Math.min(1,Math.max(0,elapsed-countDuration)/300);
   setAmount(elapsed>=duration?closing:opening+Math.floor(revenue*p)-Math.floor(loss));
   if(elapsed<duration)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(frame);
 },[opening,revenue,penalty,closing]);
 return <div className="survivor-balance"><span>目前持有物資券</span><strong className="survivor-balance-number" data-testid="survivor-balance" data-opening={opening} data-closing={closing}><Voucher amount={amount}/>{animate&&<span className="voucher-particles" aria-hidden="true">{Array.from({length:16},(_,i)=><svg key={i} className="voucher-particle" data-testid="voucher-particle" viewBox="0 0 24 16" style={{animationDelay:`${i*90}ms`,left:`${(i%5-2)*8}px`}}><path d="M2 1h20v5a2 2 0 000 4v5H2v-5a2 2 0 000-4Z" fill="#a1b88b" stroke="#526e51"/><circle cx="12" cy="8" r="3" fill="#dce7c7"/></svg>)}</span>}</strong></div>;
}
export function SurvivorLog({run,onConfirm}:{run:Run;onConfirm:()=>void}){
 const [expanded,setExpanded]=useState(false),s=survivorSummary(run);
 const rows:[string,number][]=[['商品收入',s.goods],...(s.fees?[['加工費收入',s.fees] as [string,number]]:[]),['小費收入',s.tip]];
 return <section className="survivor-log" aria-label="今日營業紀錄" data-testid="survivor-log">
  <header className="survivor-header"><small>SURVIVOR LOG</small><h2>今日營業總結</h2><span>第 {run.day} 日・黃昏</span></header>
  <div className="survivor-body" data-testid="survivor-body" tabIndex={0}>
   <div className="survivor-counts"><div><span>接待顧客</span><strong data-testid="survivor-customers">{s.customers} 位</strong></div><div><span>成功交易</span><strong data-testid="survivor-transactions">{s.transactions} 筆</strong></div></div>
   {run.trading.closed&&s.customers<run.trading.orderIds.length&&<p className="survivor-note">提前打烊，放棄 {run.trading.orderIds.length-s.customers} 位顧客。</p>}
   <dl className="survivor-income">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd><Voucher amount={value}/></dd></div>)}</dl>
   <div className="survivor-ratings"><h3>顧客滿意度</h3>{ratings.map((rating,i)=><div className="survivor-rating" key={rating} data-testid={'survivor-rating-'+i}><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill={['#688263','#8ca37b','#b3a16e','#b67d6a'][i]}/><circle cx="11" cy="12" r="1.7" fill="#34483b"/><circle cx="21" cy="12" r="1.7" fill="#34483b"/><path d={['M8 18Q16 31 24 18Z','M10 19Q16 25 22 19','M10 21H22','M10 24Q16 16 22 24'][i]} fill={i===0?'#34483b':'none'} stroke="#34483b" strokeWidth="1.8" strokeLinecap="round"/></svg><span>{rating}</span><span className="survivor-rating-track"><span style={{width:(s.customers?100*(s.ratings[i]??0)/s.customers:0)+'%',background:['#688263','#8ca37b','#b3a16e','#b67d6a'][i]}}/></span><strong>{s.ratings[i]} 位</strong></div>)}</div>
   <div className="survivor-total"><div className="survivor-revenue" data-testid="daily-revenue"><span>今日營業總收入</span><strong><Voucher amount={s.revenue}/></strong></div>{s.penalty>0&&<p data-testid="daily-penalty">歷史錯誤交易罰款 <Voucher amount={s.penalty}/></p>}<Balance opening={s.opening} revenue={s.revenue} penalty={s.penalty} closing={s.closing}/></div>
   <DebtStatus run={run}/>
   <div className="survivor-reminder"><strong>夜間防禦準備提醒</strong><p>夜幕即將降臨，請做好防禦準備，守護你的便利商店。</p></div>
  </div>
  <div className="survivor-actions">
   <button type="button" className="survivor-details-toggle" aria-expanded={expanded} aria-controls="survivor-details" onClick={()=>setExpanded(v=>!v)}>{expanded?'收合交易明細':'查看交易明細'} <span aria-hidden="true">{expanded?'⌃':'⌄'}</span></button>
   {expanded&&<div id="survivor-details" className="survivor-details" role="region" aria-label="交易明細" data-testid="survivor-details" tabIndex={0}>{run.trading.receipts.length===0?<p>今天沒有交易紀錄。</p>:run.trading.receipts.map(r=><article key={r.orderIndex} className="survivor-receipt"><div><strong>顧客 {r.orderIndex+1}</strong><span>{r.rating}</span></div><p>{r.items.length?r.items.map(id=>checkoutName(id)??id).join('、'):'未成交'}</p><p><Voucher amount={r.subtotal-(r.processingFee??0)}/>{r.tip>0&&<span> +小費{r.tip}</span>}{!!r.processingFee&&<span> +加工費{r.processingFee}</span>}</p>{budgetDiscount(r,run.trading)>0&&<p>超預算少收 <Voucher amount={budgetDiscount(r,run.trading)}/></p>}{reaction(r)&&<p className="angry" data-testid="angry-dialogue">顧客（生氣）：{reaction(r)}{cashPenalty(r)>0&&<span>｜罰款 <Voucher amount={-cashPenalty(r)}/></span>}</p>}</article>)}</div>}
   <button type="button" className="survivor-confirm" onClick={onConfirm}>開始戰鬥部署</button>
  </div>
 </section>;
}
