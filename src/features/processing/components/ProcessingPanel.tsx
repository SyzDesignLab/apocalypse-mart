import {useEffect,useRef,useState} from 'react';
import {processingConfig as c} from '../../../data/processing';
import {available,currentOrder,checkoutPrice} from '../../../domain/checkout';
import type {Run} from '../../../domain/session';
import './processing.css';
export type ProcessingAction='buy'|'brew'|'send';
export function ProcessingPanel({run,notice,onProcess}:{run:Run;notice:string;onProcess:(a:ProcessingAction)=>void}){
 const p=run.processing;
 const [open,setOpen]=useState(false);const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current;if(!open||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[open]);
 if(run.phase==='morning')return <section className="panel processing-panel" aria-label="加工設備"><h2>加工設備｜熱水機</h2><p>{p?'已購買｜次日起可接沖泡訂單':'原型設備 物資券 '+c.price+'；購買後隔日起可接沖泡訂單'}</p>{!p&&<button className="action" onClick={()=>onProcess('buy')}>購買熱水機 {'物資券 '+c.price}</button>}<p aria-live="polite">{notice}</p></section>;
 if(run.phase!=='day'&&!run.feedbackPending)return null;
 const requested=currentOrder(run.trading)?.needs.some(n=>n.kind==='product'&&n.value===c.outputId);
 const ready=!!p?.preparedCost;
 return <div className="workbench-row" aria-label="加工工作台" data-testid="workbench-row">{Array.from({length:6},(_,i)=><button key={i} className="action" disabled={i!==0||!p||!!run.feedbackPending} onClick={()=>setOpen(true)} aria-label={'加工台 '+(i+1)}>加工台 {i+1}{i===0&&p?<small>熱水機</small>:<small>未配置</small>}</button>)}
 {open&&p&&<dialog ref={dialog} className="day-dialog" aria-label="加工台 1 熱水機" onCancel={e=>{e.preventDefault();setOpen(false);}}><h2>熱水機</h2><p>泡麵原料 {available(run,c.ingredientId)} 包｜成品 {ready?1:0} 份</p>
 <p className="small">{requested?'本位顧客需要沖泡泡麵｜售價 物資券 '+checkoutPrice(run.trading,c.outputId):'僅接到沖泡訂單後可加工'}</p>
 <button className="action" disabled={!requested||ready||available(run,c.ingredientId)<1} onClick={()=>onProcess('brew')}>1. 沖泡泡麵</button>
 <button className="action" disabled={!ready||available(run,c.outputId)<1} onClick={()=>{onProcess('send');setOpen(false);}}>2. 送至收銀台</button>
 <p className="small">未售成品當日結算報廢；無需等待。</p><button className="action" autoFocus onClick={()=>setOpen(false)}>關閉</button></dialog>}</div>;
}
