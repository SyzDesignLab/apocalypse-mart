import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {activeEvent,tomorrowNotice,demandForecast} from '../../../domain/market';
import {eventById,type MarketEvent} from '../../../data/marketEvents';
import type {Run} from '../../../domain/session';
import './market.css';
const categoryName=(category:string)=>category==='醫療'?'醫療用品':category;
function effects(event:MarketEvent){
 const lines:string[]=[];
 if(event.stockPercent!==100)lines.push('供應量'+(event.stockPercent>100?'增加':'減少'));
 if(event.costPercent!==100&&event.salePercent!==100&&Math.sign(event.costPercent-100)===Math.sign(event.salePercent-100))lines.push('進價及售價'+(event.costPercent>100?'上升':'下降'));
 else {if(event.costPercent!==100)lines.push('進價'+(event.costPercent>100?'上升':'下降'));if(event.salePercent!==100)lines.push('售價'+(event.salePercent>100?'上升':'下降'));}
 if(event.demandPercent>0)lines.push('需求增加');
 return lines;
}
function News({notice,preview=false}:{notice:NonNullable<ReturnType<typeof tomorrowNotice>>;preview?:boolean}){
 const event=eventById(notice.eventId);if(!event)return null;
 return <div className={'market-news'+(preview?' preview-news':'')} data-testid={preview?'market-preview':'market-announcement'}><p className="small muted">{preview?'明日｜':'今日已生效｜'}第 {notice.effectiveDay} 日生效{notice.source==='story'?'｜劇情消息':''}</p><strong>{event.title}</strong>{effects(event).map(line=><p key={line}>{preview?'將'+line:line}</p>)}</div>;
}
export function MarketContent({run}:{run:Run}){
 const notices=run.market?.notices??[],active=activeEvent(notices,run.day),today=notices.find(n=>n.effectiveDay===run.day),tomorrow=tomorrowNotice(notices,run.day),forecast=demandForecast(run.trading.orderIds);
 return <div className="market-content"><p data-testid="market-active">今日市場：{active?active.title:'無主要事件'}</p>{today&&<News notice={today}/>}
 <div className="market-next"><h3>明日預告</h3>{tomorrow?<News notice={tomorrow} preview/>:<p>無新消息</p>}</div>
 <div className="market-demand"><h3>今日需求趨勢</h3><p data-testid="category-forecast">{forecast.popular.map(categoryName).join('、')||'暫無'}</p></div></div>;
}
export function MarketButton({run}:{run:Run}){
 const [open,setOpen]=useState(false);
 const ref=useRef<HTMLDialogElement>(null);
 const notices=run.market?.notices??[];const notice=notices.some(n=>n.effectiveDay===run.day)||tomorrowNotice(notices,run.day);
 useEffect(()=>{const d=ref.current;if(!open||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[open]);
 return <>
 <button type="button" className="action market-button" aria-label="市場消息" onClick={()=>setOpen(true)}><span className="market-button-content"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M5 8l13-5M6 12h6M6 15h6M6 18h6"/><circle cx="17" cy="15" r="2"/></svg><span>市場消息</span></span>{notice&&<span className="market-alert" data-testid="market-alert" aria-label="今日有消息">!</span>}</button>
 {open&&createPortal(<dialog ref={ref} className="market-dialog" aria-label="市場消息" onCancel={e=>{e.preventDefault();setOpen(false);}}><h2>市場消息</h2><MarketContent run={run}/><button className="action" autoFocus onClick={()=>setOpen(false)}>關閉</button></dialog>,document.body)}
 </>;
}
export function MarketRadio({run,onContinue,onMenu}:{run:Run;onContinue:()=>void;onMenu:()=>void}){
 const notice=tomorrowNotice(run.market?.notices??[],run.day);
 return <section className="panel market-radio" aria-label="收音機廣播" data-testid="market-radio">
 <p className="eyebrow">倖存者電台 · 第 {run.day} 日</p><h2>收音機廣播</h2>
 <div className="radio-stage" aria-hidden="true"><svg viewBox="0 0 260 150" width="260" height="150"><g className="radio-waves" fill="none" stroke="#e6d6a7" strokeWidth="3" strokeLinecap="round"><path d="M167 39q17-17 34 0"/><path d="M155 28q29-29 58 0"/><path d="M143 17q41-41 82 0"/></g><path d="M63 67L184 42" stroke="#dfd7ba" strokeWidth="4"/><rect x="34" y="68" width="192" height="75" rx="9" fill="#c9b98c" stroke="#554b36" strokeWidth="3"/><rect x="48" y="81" width="83" height="47" rx="4" fill="#313d36"/>{[88,96,104,112,120].map(y=><path key={y} d={'M55 '+y+'h69'} stroke="#8b9785" strokeWidth="2"/>)}<rect x="143" y="81" width="67" height="17" rx="3" fill="#ece3bd"/><path d="M155 86v7m12-7v7m12-7v7m12-7v7m12-7v7" stroke="#776e4c"/><circle cx="160" cy="116" r="9" fill="#4b5547"/><circle cx="195" cy="116" r="9" fill="#4b5547"/></svg></div>
 <div className="radio-copy" aria-live="polite">{notice?<><p>明日預告</p><News notice={notice} preview/></>:<><p>沙沙……今日無新市場消息。</p><p className="small muted">準備迎接新的一天。</p></>}</div>
 <button className="action primary" onClick={onContinue}>開始新的一天</button>
 <p className="small muted">可直接略過播報；結算及次日資料已保存。</p><button className="action" onClick={onMenu}>返回主選單</button>
 </section>;
}
