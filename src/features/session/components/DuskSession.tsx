import {gameAudio} from '../../../services/audio/gameAudio';
import {dockGeometry} from '../../../components/layout/gameViewport';
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type ReactNode} from 'react';
import type {SessionProps} from './SessionScreen';
import {GameHeader} from '../../../components/layout/GameHeader';
import {gameConfig} from '../../../config/game';
import {ProcessingPanel} from '../../processing/components/ProcessingPanel';
import {AppIcon,SurvivorIcon} from './StoreSession';
import {CheckoutPanel} from '../../checkout/components/CheckoutPanel';
import {DaySettings} from '../../checkout/components/DaySettings';
import {lockStoreLayout,type StoreLayoutSnapshot} from './storeLayout';
import {SurvivorLog} from './SurvivorLog';
import './dusk.css';

type Stage='sunset'|'lift'|'boot'|'desktop'|'summary'|'return-desktop'|'dark'|'lower'|'docked'|'shutter'|'clock-in'|'clock-hold'|'clock-out';
const duration={sunset:1500,lift:400,boot:250,desktop:350,'return-desktop':150,dark:180,lower:320,docked:400,shutter:1400,'clock-in':1000,'clock-hold':2400,'clock-out':1200} as const;
const next:Partial<Record<Stage,Stage>>={sunset:'lift',lift:'boot',boot:'desktop',desktop:'summary','return-desktop':'dark',dark:'lower',lower:'docked',docked:'shutter',shutter:'clock-in','clock-in':'clock-hold','clock-hold':'clock-out'};
const openingStyle={'--terminal-lift-duration':duration.lift+'ms','--terminal-boot-duration':duration.boot+'ms','--terminal-launch-duration':duration.desktop+'ms'} as CSSProperties;
export function DuskSession({run,notice,onProcess,deployment,onConfirm,onComplete,layout,...props}:SessionProps&{deployment:ReactNode;onConfirm:()=>void;onComplete:()=>void;layout?:StoreLayoutSnapshot}){
 const [stage,setStage]=useState<Stage>('sunset');
 const view:Stage=stage==='summary'&&!run.deploymentPending?'return-desktop':stage;
 const store=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null);
 const complete=useRef(onComplete);complete.current=onComplete;
 const lifted=['lift','boot','desktop','summary','return-desktop','dark','lower'].includes(view);
 const desktop=['boot','desktop','return-desktop','dark'].includes(view);
 const clock=view==='clock-in'||view==='clock-hold'||view==='clock-out';
 useLayoutEffect(()=>{window.scrollTo(0,0);const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;};},[]);
 useLayoutEffect(()=>{
  const element=store.current;if(!element||!layout)return;
  const sync=()=>lockStoreLayout(element,layout);
  sync();const observer=new ResizeObserver(sync);observer.observe(element);
  return()=>observer.disconnect();
 },[layout]);
 useLayoutEffect(()=>{
  if(!lifted||!frame.current||!store.current)return;
  const target=frame.current,dock=store.current.querySelector<HTMLElement>('[data-terminal-dock]');if(!dock)return;
  const place=()=>{const d=dockGeometry(dock,target);if(!Number.isFinite(d.sx)||!Number.isFinite(d.sy))return;target.style.setProperty('--dock-x',d.x+'px');target.style.setProperty('--dock-y',d.y+'px');target.style.setProperty('--dock-sx',String(d.sx));target.style.setProperty('--dock-sy',String(d.sy));};
  place();window.addEventListener('resize',place);return()=>window.removeEventListener('resize',place);
 },[lifted,view]);
 useEffect(()=>{
  if(view==='summary')return;if(view==='shutter')gameAudio.cue('shutter');if(view==='boot'||view==='dark')gameAudio.cue('terminal');
  const reduced=(document.documentElement.hasAttribute('data-dev-skip-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const id=window.setTimeout(()=>{if(view==='clock-out'){complete.current();return;}const n=next[view];if(n)setStage(n);},reduced?0:duration[view]);
  return()=>window.clearTimeout(id);
 },[view]);
 useEffect(()=>{if(view==='summary')frame.current?.focus({preventScroll:true});},[view]);
 useEffect(()=>{
  if(view!=='clock-hold'||(document.documentElement.hasAttribute('data-dev-skip-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  // Each cue coincides with the digits becoming visible again.
  const timers=[500,1100].map((ms,i)=>window.setTimeout(()=>window.dispatchEvent(new CustomEvent('apocalypse:clock-chime',{detail:{day:run.day,index:i+1,time:'05:00 PM'}})),ms));
  return()=>timers.forEach(id=>window.clearTimeout(id));
 },[view,run.day]);
 function keys(e:KeyboardEvent<HTMLDivElement>){
  if(e.key==='Escape'){e.preventDefault();return;}
  if(e.key!=='Tab')return;
  const controls=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
  const first=controls[0],last=controls.at(-1);
  if(!first||!last){e.preventDefault();return;}
  if(e.shiftKey&&(document.activeElement===first||document.activeElement===e.currentTarget)){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
 }
 return <div className="dusk-sequence" data-testid="dusk-sequence" data-stage={view}>
  {view==='clock-out'?<div className="dusk-deployment-preview" inert aria-hidden="true">{deployment}</div>:<div ref={store} className="day-screen dusk-store" data-testid="dusk-store" inert>
   <div className="day-hud"><GameHeader day={run.day} money={run.money} currency={gameConfig.currency}/></div>
   <DaySettings pending onAdvance={props.onAdvance} onMenu={props.onMenu}/>
   <CheckoutPanel run={run} notice={notice} onScan={props.onScan} onPack={props.onPack} onDeliver={props.onDeliver} onNegotiate={props.onNegotiate} onCheckout={props.onCheckout} onAcknowledge={props.onAcknowledge} terminalOpen={lifted} onOpenTerminal={()=>{}} dusk initialCategory={layout?.category} initialShelfScroll={layout?.shelfScroll}/>
   <ProcessingPanel run={run} notice={notice} onProcess={onProcess} preparing/>
  </div>}
  {lifted&&<div className="terminal-overlay dusk-terminal-overlay" style={openingStyle} data-testid="terminal-overlay" data-stage={view}>
   <div ref={frame} className="terminal-frame" data-testid="terminal-frame" data-stage={view} role="dialog" aria-modal="true" aria-label="末日終端" tabIndex={-1} onKeyDown={keys}>
    <div className="terminal-device"><div className="terminal-device-screen">
     {desktop&&<div className="terminal-desktop" data-testid="terminal-desktop"><header className="terminal-desktop-bar">第 {run.day} 日・黃昏</header><div className="terminal-apps"><button type="button" className="terminal-app" disabled aria-label="LAST MART"><AppIcon/><span>LAST MART</span></button><button type="button" className={'terminal-app'+(view==='desktop'?' auto-launch':'')} disabled aria-label="SURVIVOR LOG"><SurvivorIcon/><span>SURVIVOR LOG</span></button></div></div>}
     {view==='summary'&&<SurvivorLog run={run} onConfirm={onConfirm}/>}
    </div></div>
   </div>
  </div>}
  {(view==='shutter'||view==='clock-in')&&<div className="dusk-curtain" aria-hidden="true"><div className="dusk-shutter" data-testid="dusk-shutter" data-closing={view==='shutter'}/></div>}
  {clock&&<div className="dusk-clock" data-testid="dusk-clock" data-clock-stage={view} aria-label={'DAY '+run.day+' 05:00 PM'}><div className="dusk-clock-copy"><strong data-testid="dusk-clock-day">DAY {run.day}</strong><span className="dusk-clock-line"/><span className="dusk-clock-digits" data-testid="dusk-clock-digits">05:00 PM</span></div></div>}
 </div>;
}
