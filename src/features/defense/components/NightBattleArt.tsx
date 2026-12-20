import type {DevSettings,TestSpeed} from '../../../domain/devSettings';
import {gateFloatingAmount} from '../../../config/construction';
import {useId,useLayoutEffect,useState,type RefObject} from 'react';
import {combatTotals,combatSchedule,zombieSpec,modelOf,waveCount,roadEdge,fullyEntered,type NightCombat,type ZombieKind} from '../../../domain/nightCombat';
import {nightBalance} from '../../../config/nightBalance';
import {Voucher} from '../../../components/layout/Voucher';
import type {Run} from '../../../domain/session';
type Geometry={x:number;y:number;w:number;h:number};
// Called by DefensePanel, the owner of both DOM refs. A child layout effect can
// run before its ancestor host ref is attached, especially on initial mount/reload.
export function useNightBattleGeometry(enabled:boolean,world:RefObject<HTMLDivElement|null>,grid:RefObject<HTMLDivElement|null>,zoom:number){
 const [geometry,setGeometry]=useState<Geometry|null>(null);
 useLayoutEffect(()=>{
  if(!enabled)return;
  const field=world.current,board=grid.current,first=board?.querySelector<HTMLElement>('[data-defense-slot="1"]'),second=board?.querySelector<HTMLElement>('[data-defense-slot="2"]');
  if(!field||!board||!first||!second)return;
  const update=()=>{
   const a=field.getBoundingClientRect(),b=first.getBoundingClientRect(),c=second.getBoundingClientRect(),pitch=c.left-b.left;
   if(pitch<=0||a.width<=0||a.height<=0)return;
   const next={x:(a.left-b.left)/pitch,y:(a.top-b.top)/pitch,w:a.width/pitch,h:a.height/pitch};
   setGeometry(old=>old&&old.x===next.x&&old.y===next.y&&old.w===next.w&&old.h===next.h?old:next);
  };
  update();const observer=new ResizeObserver(update);observer.observe(field);observer.observe(board);observer.observe(first);observer.observe(second);window.addEventListener('resize',update);
  return()=>{observer.disconnect();window.removeEventListener('resize',update);};
 },[enabled,world,grid,zoom]);
 return geometry;
}
const colors:Record<ZombieKind,string>={walker:'#859e7b',runner:'#a0a47b',swarm:'#bac6a0',brute:'#82908d',giant:'#ae8167'};
function ZombieBody({kind}:{kind:ZombieKind}){
 const color=colors[kind];
 return <><ellipse cy=".15" rx=".22" ry=".085" fill="#1d2825" opacity=".7"/><path d="M-.14 .18L-.16 -.07 .16 -.07 .14 .18Z" fill={color} stroke="#293d33" strokeWidth=".025"/><path d="M-.07 .16l-.04 .08M.07 .16l.04 .08" stroke={color} strokeWidth=".065" strokeLinecap="round"/><circle cy="-.13" r=".12" fill="#b5baa1" stroke="#2c4034" strokeWidth=".025"/><path d="M-.06 -.15h.035m.055 0h.035" stroke="#713e39" strokeWidth=".035" strokeLinecap="round"/><path d="M-.16 -.03l-.09 .13m.41 -.13l.09 .13" stroke={color} strokeWidth=".06" strokeLinecap="round"/>{kind==='brute'&&<><rect x="-.17" y="-.05" width=".34" height=".19" rx=".03" fill="#677d76" stroke="#afbbb5" strokeWidth=".02"/><path d="M-.1 -.16a.1 .1 0 0 1 .2 0" stroke="#61736b" strokeWidth=".065" fill="none"/></>}{kind==='giant'&&<path d="M-.16 -.02L-.23 .09 .23 .09 .16 -.02" fill="#a98061" stroke="#735b49" strokeWidth=".03"/>}</>;
}
export function NightBattleArt({combat,geometry,day,rows,settings}:{combat:NightCombat|undefined;geometry:Geometry|null;day:number;rows:number;settings?:DevSettings}){
 const clip=useId();
 if(!combat||!geometry)return null;
 const model=modelOf(combat),edge=roadEdge(rows);
 // The yard stays aligned to its cells; the road extends all the way to the
 // actual viewport-world edges (rather than an invisible interior spawn line).
 const point=(x:number,y:number)=>{
  if(model===1||y<=rows)return {x,y};
  const blend=Math.min(1,Math.max(0,(y-rows)/.8));
  return {x:x+(geometry.x+x*(geometry.w/6)-x)*blend,y:rows+(y-rows)*(geometry.y+geometry.h-rows)/(edge-rows)};
 };
 const ordinals=new Map<number,number>();
 const numbers=combat.effects.filter(e=>e.amount!==undefined).map(e=>{const ordinal=ordinals.get(e.at)??0;ordinals.set(e.at,ordinal+1);return {...e,ordinal};});
 const motionless=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;

 return <svg className="night-battle-art" data-testid="night-battle-art" aria-hidden="true" viewBox={`${geometry.x} ${geometry.y} ${geometry.w} ${geometry.h}`} preserveAspectRatio="none">
 <defs><clipPath id={clip}><rect x={geometry.x} y={geometry.y} width={geometry.w} height={geometry.h}/></clipPath></defs>

 {combat.effects.filter(e=>e.amount===undefined).map((event,i)=>{const e={...event,...point(event.x,event.y)};const age=combat.elapsed-e.at;if(e.kind==='kill'&&e.enemyKind){const z=zombieSpec(e.enemyKind,day,model,combat.tuning,combat.rules??0,combat.enhancements?.balance);return <g key={'death-'+e.enemyId} data-testid="enemy-death" opacity={Math.max(0,1-age/nightBalance.corpseMs)} transform={`translate(${e.x} ${e.y}) rotate(${Math.min(90,age/2+20)}) scale(${z.extent/.28})`}><ZombieBody kind={e.enemyKind}/></g>;}
 return <g key={e.at+'-'+i} opacity={Math.max(.18,1-age/500)}>
 {e.kind==='shot'?<line x1={e.fromX} y1={e.fromY} x2={e.x} y2={e.y} stroke="#ffd78a" strokeWidth=".045" strokeLinecap="round"/>:e.kind==='shock'?<><path d={`M${e.fromX} ${e.fromY}L${(e.fromX+e.x)/2+.1} ${(e.fromY+e.y)/2-.16}L${e.x} ${e.y}`} fill="none" stroke="#b2f4ff" strokeWidth=".065"/><circle cx={e.x} cy={e.y} r=".52" stroke="#a6e8ff" fill="none" strokeWidth=".035"/></>:<circle cx={e.x} cy={e.y} r={e.kind==='mortar'?1.2:e.kind==='gate'?.32:.24} fill={e.kind==='mortar'?'#eeab66':e.kind==='gate'?'#efb96f':'#b6b69a'} fillOpacity=".32" stroke="#f6d4a0" strokeWidth=".04"/>}</g>;})}
 <g clipPath={model===2?'url(#'+clip+')':undefined}>
 {combat.enemies.map(e=>{const z=zombieSpec(e.kind,day,model,combat.tuning,combat.rules??0,combat.enhancements?.balance),p=point(e.x,e.y),status=combat.enhancements?.statuses[e.id];return <g key={e.id} data-testid={'enemy-'+e.id} data-entered={fullyEntered(e,rows,model)} transform={`translate(${p.x} ${p.y}) scale(${z.extent/.28})`}><ZombieBody kind={e.kind}/>{status?.burn&&<path data-testid="enemy-burning" d="M-.22 .05q-.1-.18 .05-.32 0 .1 .08 .1 .1-.12 .09-.26 .19 .17 .19 .38" fill="none" stroke="#eeb164" strokeWidth=".03"/>}{status?.shock&&<path data-testid="enemy-shocked" d="M.18-.32 .12-.12 .25-.14 .14 .07" fill="none" stroke="#abd9e3" strokeWidth=".035"/>}{!settings?.hideHealth&&<><rect x="-.18" y="-.34" width=".36" height=".05" rx=".02" fill="#27332b"/><rect x="-.18" y="-.34" width={.36*e.hp/z.hp} height=".05" rx=".02" fill="#dd927b"/></>}{settings?.showCollision&&<circle r=".28" fill="none" stroke={fullyEntered(e,rows,model)?"#8fff80":"#ffb27d"} strokeWidth=".025"/>}{e.controlUntil>combat.elapsed&&<circle r=".28" stroke="#92d6eb" strokeWidth=".025" strokeDasharray=".08 .04" fill="none"/>}</g>;})}
 </g>
 {numbers.map(e=>{const age=combat.elapsed-e.at,p=point(e.x,e.y),offset=(e.ordinal%5-2)*.11;return <text key={e.at+'-damage-'+e.ordinal} data-testid={e.kind==='heal'?'heal-number':'damage-number'} data-amount={e.amount} data-kind={e.kind} x={p.x+offset} y={p.y-.45-(motionless?0:age/600*.48)} fill={e.kind==='heal'?'#b6f5a0':e.kind==='gateDamage'?'#ff9d91':'#fff2cf'} stroke="#26332c" strokeWidth=".055" paintOrder="stroke" fontSize={e.kind==='gateDamage'?".40":".32"} fontWeight="800" textAnchor="middle" opacity={motionless?1:Math.min(1,(600-age)/180)}>{e.kind==='heal'?'+':e.kind==='gateDamage'?'-':''}{e.amount!==undefined&&(e.kind==='heal'||e.kind==='gateDamage')?gateFloatingAmount(e.amount):e.amount}</text>;})}
 </svg>;
}
export function NightHUD({run,speed,onSpeed,onPause,onSettings,zoom,onReset,stalled,onRetry}:{run:Run;speed:TestSpeed;onSpeed:(speed:TestSpeed)=>void;onPause:()=>void;onSettings:()=>void;zoom:number;onReset:()=>void;stalled:boolean;onRetry:()=>void}){
 const combat=run.nightCombat,model=modelOf(combat),schedule=combatSchedule(run.day,model,combat?.tuning,combat?.extraSpawns),killed=combat?combatTotals(combat.stats).killed:0;
 return <header className="deployment-hud night-hud" data-testid="night-hud">
 <div className="deployment-top"><strong>DAY {run.day}</strong><time>夜間</time><span className="deployment-money"><Voucher amount={run.money}/></span><button className="deployment-gear" aria-label="設定" onClick={onSettings}>⚙</button></div>
 <div className="night-status"><strong>第 {combat?.wave??0} / {waveCount(run.day,model)} 波</strong><span>剩餘敵人 {schedule.length-killed} ・場上 {combat?.enemies.length??0}</span><progress aria-label="戰鬥進度" value={killed} max={schedule.length}/></div>
 <div className="night-controls"><button className="action" onClick={()=>onPause()}>{run.defensePaused?'繼續夜晚':'暫停夜晚'}</button><button className="action" aria-label="戰鬥速度" onClick={()=>onSpeed(speed===1?2:1)}>{speed}×</button><button className="action" onClick={onReset}>全景 {zoom.toFixed(2)}×</button></div>
 {run.devSettings?.showDamage&&<p className="night-paused">測試總傷害 {combat?combatTotals(combat.stats).damage:0}</p>}
 {run.defensePaused&&<p role="status" className="night-paused">已暫停，交易與移動停止；可查看設備及鏡頭。</p>}
 {stalled&&<button className="action" onClick={onRetry}>存檔失敗，重新嘗試戰鬥</button>}
 </header>;
}
