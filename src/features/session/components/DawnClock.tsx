import {useEffect,useState} from 'react';
import './dusk.css';
import {StoreExterior} from '../../defense/components/DeploymentArt';
type Stage='clock-in'|'clock-hold'|'clock-out'|'done';
export function DawnClock({day,onComplete}:{day:number;onComplete:()=>void}){
 const [stage,setStage]=useState<Stage>('clock-in');
 useEffect(()=>{
  const reduced=document.documentElement.hasAttribute('data-dev-skip-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(stage==='done')return;
  const next=stage==='clock-in'?'clock-hold':stage==='clock-hold'?'clock-out':'done';
  const duration=stage==='clock-in'?1000:stage==='clock-hold'?2400:1200;
  const timer=window.setTimeout(()=>setStage(next),reduced?0:duration);
  const chimes=stage==='clock-hold'&&!reduced?[500,1100].map((ms,i)=>window.setTimeout(()=>window.dispatchEvent(new CustomEvent('apocalypse:clock-chime',{detail:{day,index:i+1,time:'04:00 AM'}})),ms)):[];
  return()=>{window.clearTimeout(timer);chimes.forEach(id=>window.clearTimeout(id));};
 },[day,stage]);
 useEffect(()=>{if(stage==='done')onComplete();},[stage,onComplete]);
 if(stage==='done')return null;
 return <><div className={'dawn-landscape'+(stage==='clock-out'?' dawn-light':'')} aria-hidden="true"><StoreExterior/></div><div className="dusk-clock" data-testid="dawn-clock" data-clock-stage={stage} aria-label={'DAY '+day+' 04:00 AM'}><div className="dusk-clock-copy"><strong>DAY {day}</strong><span className="dusk-clock-line"/><span className="dusk-clock-digits">04:00 AM</span></div><button className="dawn-skip action" onClick={()=>setStage('done')}>略過轉場</button></div></>;
}
