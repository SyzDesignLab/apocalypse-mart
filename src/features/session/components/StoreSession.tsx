import {useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent,type CSSProperties} from 'react';
import type {SessionProps} from './SessionScreen';
import {GameHeader} from '../../../components/layout/GameHeader';
import {Voucher} from '../../../components/layout/Voucher';
import {gameConfig} from '../../../config/game';
import {products,categories} from '../../../data/products';
import {inventoryCapacity} from '../../../domain/inventory';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {ProductIcon} from '../../checkout/components/ProductIcon';
import {CounterFixtures} from '../../checkout/components/CounterFixtures';
import {CheckoutPanel} from '../../checkout/components/CheckoutPanel';
import {DaySettings} from '../../checkout/components/DaySettings';
import {ProcessingPanel} from '../../processing/components/ProcessingPanel';
import {ProcurementPanel} from '../../procurement/components/ProcurementPanel';
import './terminal.css';

type Stage='closed'|'lift'|'boot'|'desktop'|'shop'|'offline'|'return-desktop'|'dark'|'lower';
// Greybox timings only. The game phase, money and stock never depend on animation timers.
const timing={lift:300,boot:180,returnDesktop:150,dark:180,lower:320};
const morningOpening={lift:400,boot:250,launch:350};
export function MorningCheckout({run,dusk=false,lifted=true}:{run:SessionProps['run'];dusk?:boolean;lifted?:boolean}){
 const stocked=products.filter(p=>run.inventory.items.some(i=>i.productId===p.id));
 const empty=Math.max(0,inventoryCapacity(run.inventory)-stocked.length);
 return <section className="checkout-panel morning-checkout" aria-hidden="true">
  <div className="customer-scene morning-window" data-testid={dusk?"dusk-customer-scene":"morning-customer-scene"}>
   {dusk?<svg className="dusk-landscape" data-testid="dusk-landscape" viewBox="0 0 320 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#817e89"/><stop offset="1" stopColor="#dba17a"/></linearGradient></defs><rect width="320" height="260" fill="url(#dusk-sky)"/><circle cx="237" cy="159" r="33" fill="#f2c38b"/><path d="M0 166L49 136L96 166L156 132L220 157L270 126L320 164V260H0Z" fill="#6f7668"/><path d="M0 198L62 171L118 192L204 169L320 190V260H0Z" fill="#838573"/><path d="M160 0V260M0 130H320" stroke="#d6c5a8" strokeWidth="5"/></svg>:<svg className="dawn-landscape" viewBox="0 0 320 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="dawn-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9bafad"/><stop offset="1" stopColor="#efd0a3"/></linearGradient></defs><rect width="320" height="260" fill="url(#dawn-sky)"/><circle cx="85" cy="127" r="28" fill="#f5dba4"/><path d="M0 166L49 136L96 166L156 132L220 157L270 126L320 164V260H0Z" fill="#8f9e90"/><path d="M0 198L62 171L118 192L204 169L320 190V260H0Z" fill="#a6ae94"/><path d="M160 0V260M0 130H320" stroke="#d6d7c2" strokeWidth="5"/></svg>}
   <CounterFixtures open={lifted} disabled/>
  </div>
  <div className="register"><div className="scan-zone"/><div className="register-display"><strong className="morning-register-empty">　</strong><div className="checkout-button paper-bag-button"><ProductIcon id={paperBagId}/><small className="bag-stock-label"><Voucher amount={1}/>｜{bagsOf(run).quantity} 個</small></div></div></div>
  <div className="customer-feedback">　</div>
  <div className="category-tabs">{(['全部',...categories] as const).map(c=><button key={c} disabled aria-pressed={c==='全部'}>{c==='生活用品'?'用品':c}</button>)}</div>
  <div className="shelf-wall">{stocked.map(p=>{const count=run.inventory.items.find(i=>i.productId===p.id)?.quantity??0;return <div className="shelf-item" key={p.id}><span className="shelf-icons">{Array.from({length:Math.min(count,3)},(_,i)=><ProductIcon key={i} id={p.id}/>)}</span><span className="shelf-label"><b className="morning-product-label" data-label={p.name}/><span><Voucher amount={run.trading.prices[p.id]??0}/>｜{count} 件</span></span></div>;})}{Array.from({length:empty},(_,i)=><div className="shelf-item shelf-vacant empty" key={i}><span className="shelf-icons"><span className="empty-slot">空貨架</span></span></div>)}</div>
  <div className="stock-footer"><span>全部貨架｜剩餘庫存 {run.inventory.items.reduce((n,i)=>n+i.quantity,0)} 件</span><span>{run.inventory.items.length} / {inventoryCapacity(run.inventory)} 種</span></div>
 </section>;
}
export function AppIcon(){return <svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="9" fill="#ded3b5"/><path d="M8 12h7l5 21h18l5-15H17" stroke="#536f56" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none"/><circle cx="23" cy="38" r="3" fill="#536f56"/><circle cx="36" cy="38" r="3" fill="#536f56"/></svg>;}
export function SurvivorIcon(){return <svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="9" fill="#ded3b5"/><rect x="12" y="7" width="27" height="34" rx="4" fill="#536f56"/><rect x="17" y="11" width="18" height="26" rx="2" fill="#c4cfb0"/><path d="M9 15h9M9 24h9M9 33h9M21 17h10M21 23h10M21 29h7" stroke="#536f56" strokeWidth="2" strokeLinecap="round"/></svg>;}
export function StoreSession(props:SessionProps){
 const {run,notice,onAdvance,onMenu,onBuy,onConfirmPurchase,onScan,onPack,onDeliver,onNegotiate,onCheckout,onAcknowledge,onProcess}=props;
 const morning=run.phase==='morning';
 const opening=morning?morningOpening:timing;
 // Keep the CSS animation and the stage timer on the same duration source.
 const openingStyle={'--terminal-lift-duration':`${opening.lift}ms`,'--terminal-boot-duration':`${opening.boot}ms`,'--terminal-launch-duration':`${morningOpening.launch}ms`} as CSSProperties;
 const [stage,setStage]=useState<Stage>(()=>morning?'lift':'closed');
 const morningJourney=useRef(morning);
 const open=stage!=='closed';
 // The phase is committed by the existing action first. A failed save or cancelled
 // confirmation leaves the app open. Hide the first customer until the return ends.
 const view:Stage=stage==='shop'&&!morning?'return-desktop':stage;
 const preparing=morning||(morningJourney.current&&open);
 const store=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null);
 const restoreFocus=useRef(false);
 useLayoutEffect(()=>{if(morningJourney.current)window.scrollTo(0,0);},[]);
 useLayoutEffect(()=>{
  if(!open||!frame.current||!store.current)return;
  const target=frame.current,background=store.current;
  const dock=background.querySelector<HTMLElement>('[data-terminal-dock]');
  if(!dock)return;
  const place=()=>{
   const d=dock.getBoundingClientRect(),w=target.offsetWidth,h=target.offsetHeight;
   if(!w||!h)return;
   target.style.setProperty('--dock-x',d.left+d.width/2-window.innerWidth/2+'px');
   target.style.setProperty('--dock-y',d.top+d.height/2-window.innerHeight/2+'px');
   target.style.setProperty('--dock-sx',String(d.width/w));
   target.style.setProperty('--dock-sy',String(d.height/h));
  };
  place();window.addEventListener('resize',place);
  return()=>window.removeEventListener('resize',place);
 },[open,view]);
 useEffect(()=>{
  const transition:{next:Stage;ms:number}|undefined=
   view==='lift'?{next:'boot',ms:opening.lift}:view==='boot'?{next:'desktop',ms:opening.boot}:
   view==='desktop'&&morning?{next:'shop',ms:morningOpening.launch}:view==='return-desktop'?{next:'dark',ms:timing.returnDesktop}:
   view==='dark'?{next:'lower',ms:timing.dark}:view==='lower'?{next:'closed',ms:timing.lower}:undefined;
  if(!transition)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const id=window.setTimeout(()=>{if(transition.next==='closed')morningJourney.current=false;setStage(transition.next);},reduced?0:transition.ms);
  return()=>window.clearTimeout(id);
 },[view,morning,opening]);
 useEffect(()=>{if(open){const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;};}if(restoreFocus.current){restoreFocus.current=false;store.current?.querySelector<HTMLButtonElement>('[data-terminal-dock]')?.focus({preventScroll:true});}},[open]);
 useEffect(()=>{if(view==='shop'||view==='offline'||(view==='desktop'&&!preparing))frame.current?.focus({preventScroll:true});},[view,preparing]);
 function launch(){if(stage!=='closed'||morning||run.feedbackPending)return;restoreFocus.current=true;setStage('lift');}
 function close(){if(view==='desktop'&&!morning)setStage('dark');}
 function keys(e:KeyboardEvent<HTMLDivElement>){
  if(document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'&&!morning){if(view==='offline'){e.preventDefault();setStage('desktop');}else if(view==='desktop'){e.preventDefault();close();}}
  if(e.key==='Tab'){
   const focusable=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
   const first=focusable[0],last=focusable.at(-1);
   if(!first||!last){e.preventDefault();return;}
   if(e.shiftKey&&(document.activeElement===first||document.activeElement===e.currentTarget)){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
 }
 const desktop=view==='boot'||view==='desktop'||view==='return-desktop'||view==='dark';
 return <>
  <div ref={store} className="day-screen" data-testid={morning?'morning-store':'day-screen'} data-preparing={preparing} inert={open||preparing}>
   <div className="day-hud"><GameHeader day={run.day} money={run.money} currency={gameConfig.currency} preparing={preparing}/></div>
   {preparing?<div className="day-toolbar" aria-hidden="true"><span className="action gear-button morning-gear"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg></span></div>:<DaySettings pending={!!run.feedbackPending} onAdvance={onAdvance} onMenu={onMenu}/>}
   {preparing?<MorningCheckout run={run}/>:<CheckoutPanel key={run.trading.index-(run.feedbackPending?1:0)} run={run} notice={notice} onScan={onScan} onPack={onPack} onDeliver={onDeliver} onNegotiate={onNegotiate} onCheckout={onCheckout} onAcknowledge={onAcknowledge} terminalOpen={open} onOpenTerminal={launch}/>}
   <ProcessingPanel run={run} notice={notice} onProcess={onProcess} preparing={preparing}/>
  </div>
  {open&&<div className="terminal-overlay" style={openingStyle} data-testid="terminal-overlay" data-stage={view}>
   <div ref={frame} className="terminal-frame" data-testid={morning?'morning-screen':'terminal-frame'} data-stage={view} role="dialog" aria-modal="true" aria-label="末日終端" tabIndex={-1} onKeyDown={keys}>
    {view==='shop'?<div className="morning-screen"><ProcurementPanel run={run} notice={notice} onBuy={onBuy} onConfirmPurchase={onConfirmPurchase} onAdvance={onAdvance} onMenu={onMenu}/></div>:
     <div className="terminal-device"><div className={'terminal-device-screen'+(view==='lift'||view==='lower'?' terminal-dark-screen':'')}>
      {desktop&&<div className="terminal-desktop" data-testid="terminal-desktop"><header className="terminal-desktop-bar"><span>第 {run.day} 日・{preparing?'清晨':'營業中'}</span>{!preparing&&<button type="button" aria-label="關閉末日終端" className="terminal-close" onClick={close} disabled={view!=='desktop'}>×</button>}</header><div className="terminal-apps"><button type="button" className={'terminal-app'+(morning&&view==='desktop'?' auto-launch':'')} aria-label="LAST MART" disabled={preparing||view!=='desktop'} onClick={()=>setStage('offline')}><AppIcon/><span>LAST MART</span></button><button type="button" className="terminal-app" aria-label="SURVIVOR LOG" disabled><SurvivorIcon/><span>SURVIVOR LOG</span></button></div></div>}
      {view==='offline'&&<div className="terminal-offline" data-testid="terminal-offline"><header className="terminal-desktop-bar"><strong>LAST MART</strong><button type="button" className="terminal-close" aria-label="關閉 LAST MART" onClick={()=>setStage('desktop')}>×</button></header><div className="terminal-offline-message"><svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#82917d" strokeWidth="4" strokeLinecap="round"><path d="M8 22Q32 2 56 22M16 32Q32 18 48 32M25 42Q32 36 39 42"/></g><circle cx="32" cy="51" r="3.5" fill="#82917d"/><path d="M10 9L54 55" stroke="#e1dec8" strokeWidth="9"/><path d="M10 9L54 55" stroke="#ac7763" strokeWidth="4" strokeLinecap="round"/></svg><p><strong>LAST MART</strong> 離線中</p><p>營業時間：4:00am~7:00am</p></div></div>}
     </div></div>}
   </div>
  </div>}
 </>;
}
