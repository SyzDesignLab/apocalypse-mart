import {useEffect,useState,type CSSProperties} from 'react';
import {Voucher} from '../../../components/layout/Voucher';

export const reducedBreachMotion=()=>document.documentElement.hasAttribute('data-dev-skip-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const duration=1500;
// Pure presentation. The money value and the charge are already committed by
// finishDefense; the animation never calls the game session or the save service.
export function BreachBalance({before,after}:{before:number;after:number}){
 const [amount,setAmount]=useState(()=>reducedBreachMotion()?after:before);
 const [particles,setParticles]=useState(()=>before>after&&!reducedBreachMotion());
 useEffect(()=>{
  if(before<=after||reducedBreachMotion()){setAmount(after);setParticles(false);return;}
  setAmount(before);setParticles(true);
  const start=performance.now();let frame=0;
  function tick(now:number){const progress=Math.min(1,(now-start)/duration);setAmount(progress===1?after:before-Math.floor((before-after)*(1-(1-progress)**2)));if(progress<1)frame=requestAnimationFrame(tick);}
  frame=requestAnimationFrame(tick);
  const cleanup=window.setTimeout(()=>setParticles(false),2500);
  return()=>{cancelAnimationFrame(frame);window.clearTimeout(cleanup);};
 },[before,after]);
 return <div className="breach-balance">
  <span>剩餘物資券</span>
  <strong className="breach-balance-number" data-testid="battle-after" data-before={before} data-after={after}><Voucher amount={amount}/>
   {particles&&<span className="breach-particles" aria-hidden="true">{Array.from({length:20},(_,i)=>{
    const spread=(i%7-3)*39+(i%3-1)*8;
    return <svg key={i} className="breach-voucher-particle" data-testid="breach-voucher-particle" viewBox="0 0 44 24" style={{'--fly-x':spread+'px','--fly-y':(-62-(i%5)*25)+'px','--fly-angle':(spread/3)+'deg',animationDelay:i*45+'ms'} as CSSProperties}>
     <path className="voucher-wing left-wing" d="M14 11Q6 1 0 2Q0 14 14 18Z" fill="#e39a8c" stroke="#9d4b47"/>
     <path className="voucher-wing right-wing" d="M30 11Q38 1 44 2Q44 14 30 18Z" fill="#e39a8c" stroke="#9d4b47"/>
     <path d="M12 5h20v5a2 2 0 000 4v5H12v-5a2 2 0 000-4Z" fill="#c7514c" stroke="#f9b7a1"/><path d="M18 7v2m0 2v2m0 2v2" stroke="#f8c8ac"/>
    </svg>;
   })}</span>}
  </strong>
 </div>;
}
