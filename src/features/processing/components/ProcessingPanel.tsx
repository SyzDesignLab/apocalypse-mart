import {useEffect,useRef,useState} from 'react';
import {processingConfig as c} from '../../../data/processing';
import {available,currentOrder,checkoutPrice} from '../../../domain/checkout';
import {Voucher} from '../../../components/layout/Voucher';
import {ProductIcon} from '../../checkout/components/ProductIcon';
import type {Run} from '../../../domain/session';
import './processing.css';
export type ProcessingAction='buy'|'brew'|'send';
type Step='empty'|'sealed'|'opened'|'sauce-open'|'sauce-in'|'powder-open'|'seasoned'|'pouring'|'filled'|'finished';
export function ProcessingPanel({run,notice,onProcess}:{run:Run;notice:string;onProcess:(a:ProcessingAction)=>void}){
 const p=run.processing,ready=!!p?.preparedCost;
 const [open,setOpen]=useState(false),[step,setStep]=useState<Step>('empty');const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current;if(!open||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[open]);
 useEffect(()=>{if(step!=='pouring')return;const t=window.setTimeout(()=>setStep('filled'),1000);return()=>clearTimeout(t);},[step]);
 if(run.phase!=='day'&&!run.feedbackPending)return null;
 const requested=currentOrder(run.trading)?.needs.some(n=>n.kind==='product'&&n.value===c.outputId);
 const complete=ready||step==='finished';
 function close(){if(ready&&available(run,c.outputId)>0)onProcess('send');setOpen(false);setStep('empty');}
 function openBench(){setStep(ready?'finished':'empty');setOpen(true);}
 const lidOpen=!['empty','sealed','finished'].includes(step)&&!ready;
 const instructions:Record<Step,string>={empty:'從右側選擇泡麵',sealed:'撕開杯麵的紙蓋',opened:'撕開醬包', 'sauce-open':'倒入醬料','sauce-in':'撕開粉包','powder-open':'倒入調味粉',seasoned:'按下熱水機出水鍵',pouring:'正在加熱水…',filled:'水滿了，蓋回紙蓋',finished:'完成！關閉加工台即可送至櫃檯'};
 return <div className="workbench-row" aria-label="加工工作台" data-testid="workbench-row">{Array.from({length:6},(_,i)=><button key={i} className="action" disabled={i!==0||!p||!!run.feedbackPending} onClick={openBench} aria-label={'加工台 '+(i+1)}>加工台 {i+1}{i===0&&p?<small>熱水機</small>:<small>未配置</small>}</button>)}
 {open&&p&&<dialog ref={dialog} className="day-dialog interactive-bench" aria-label="加工台 1 熱水機" onCancel={e=>{e.preventDefault();close();}}><header><h2>熱水機</h2><button className="action" aria-label="關閉加工台" onClick={close}>×</button></header>
 <p>{requested?<>沖泡泡麵｜售價 <Voucher amount={checkoutPrice(run.trading,c.outputId)}/></>:'僅接到沖泡訂單後可加工'}</p><div className="bench-grid"><div className="bench-stage"><svg viewBox="0 0 220 270" aria-hidden="true"><rect width="220" height="270" fill="#a8b6ad"/><rect y="200" width="220" height="70" fill="#ba9a71"/><rect x="20" y="10" width="180" height="190" rx="9" fill="#77877e" stroke="#45594e" strokeWidth="3"/><rect x="30" y="20" width="160" height="40" rx="4" fill="#34463d"/><rect x="40" y="29" width="77" height="20" rx="3" fill="#b1c7aa"/><circle cx="165" cy="39" r="13" fill={step==='seasoned'?'#cc6952':'#9b7463'}/><rect x="42" y="70" width="136" height="121" rx="4" fill="#34463d"/><path d="M101 60h18v38h-18Z" fill="#c4c8b9"/>{step==='pouring'&&<g className="water-flow" stroke="#8ed6e5" strokeWidth="3"><path d="M105 98v46m6-46v49m6-49v46"/></g>}
 {(step!=='empty'||ready)&&<g><path d="M70 151H150L139 212H81Z" fill="#eadab6" stroke="#9a7754" strokeWidth="2"/><path d="M78 180H142L138 201H82Z" fill="#ac6650"/><text x="110" y="195" textAnchor="middle" fill="#fff4dd" fontSize="15">泡麵</text><ellipse cx="110" cy="151" rx="40" ry="15" fill={step==='filled'||step==='pouring'?'#b89552':'#d4bd88'}/>{lidOpen&&<g stroke="#f2d389" strokeWidth="3" fill="none"><path d="M78 149q8-8 15 0t15 0t15 0t15 0"/></g>}{lidOpen?<path className="peel-lid" d="M70 151Q72 90 110 96Q149 92 150 151Q110 132 70 151Z" fill="#e8e3d4" stroke="#a29b88" strokeWidth="2"/>:<ellipse className={complete?'closed-lid':''} cx="110" cy="151" rx="41" ry="15" fill="#e8e3d4" stroke="#a29b88"/>}{complete&&<path className="chopsticks" d="M65 142l91 18m-91-11 91 18" stroke="#9c7549" strokeWidth="4" strokeLinecap="round"/>}</g>}
 </svg><button className="water-control" aria-label="熱水機出水" disabled={step!=='seasoned'||ready} onClick={()=>setStep('pouring')}>出水</button>
 {step==='sealed'&&!ready&&<button className="lid-control" onClick={()=>setStep('opened')}>撕開紙蓋</button>}
 {step==='filled'&&!ready&&<button className="lid-control" onClick={()=>{onProcess('brew');setStep('finished');}}>蓋回紙蓋</button>}
 <div className="seasonings">{['opened','sauce-open','sauce-in','powder-open','seasoned'].includes(step)&&<><button className="sauce" disabled={step!=='opened'&&step!=='sauce-open'} onClick={()=>setStep(step==='opened'?'sauce-open':'sauce-in')}>{step==='opened'?'撕醬包':step==='sauce-open'?'倒醬料':'醬料✓'}</button><button className="powder" disabled={step!=='sauce-in'&&step!=='powder-open'} onClick={()=>setStep(step==='sauce-in'?'powder-open':'seasoned')}>{step==='sauce-in'?'撕粉包':step==='powder-open'?'倒粉包':step==='seasoned'?'粉包✓':'粉包'}</button></>}</div>
 {step==='sauce-in'||step==='seasoned'?<span className="seasoning-fall" aria-hidden="true">···</span>:null}</div>
 <aside className="bench-ingredients"><strong>可加工物品</strong><button className="action" disabled={!requested||ready||step!=='empty'||available(run,c.ingredientId)<1} onClick={()=>setStep('sealed')}><ProductIcon id={c.ingredientId}/>泡麵 ×{available(run,c.ingredientId)}</button></aside></div>
 <p role="status">{ready?instructions.finished:instructions[step]} {notice}</p>{step==='finished'&&!ready&&<button className="action" onClick={()=>onProcess('brew')}>重試保存成品</button>}<button className="action" onClick={close}>關閉</button></dialog>}</div>;
}
