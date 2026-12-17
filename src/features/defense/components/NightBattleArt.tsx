import {useLayoutEffect,useState,type RefObject} from 'react';
import {combatTotals,waveSchedule,zombieCatalog,type NightCombat} from '../../../domain/nightCombat';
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
export function NightBattleArt({combat,geometry}:{combat:NightCombat|undefined;geometry:Geometry|null}){
 if(!combat||!geometry)return null;
 return <svg className="night-battle-art" data-testid="night-battle-art" aria-hidden="true" viewBox={`${geometry.x} ${geometry.y} ${geometry.w} ${geometry.h}`} preserveAspectRatio="none">
 {combat.effects.map((e,i)=><g key={e.at+'-'+i} opacity={Math.max(.18,1-(combat.elapsed-e.at)/500)}>
 {e.kind==='shot'?<line x1={e.fromX} y1={e.fromY} x2={e.x} y2={e.y} stroke="#ffd78a" strokeWidth=".045" strokeLinecap="round"/>:e.kind==='shock'?<><path d={`M${e.fromX} ${e.fromY}L${(e.fromX+e.x)/2+.1} ${(e.fromY+e.y)/2-.16}L${e.x} ${e.y}`} fill="none" stroke="#b2f4ff" strokeWidth=".065"/><circle cx={e.x} cy={e.y} r=".52" stroke="#a6e8ff" fill="none" strokeWidth=".035"/></>:<circle cx={e.x} cy={e.y} r={e.kind==='mortar'?.75:e.kind==='gate'?.32:.24} fill={e.kind==='mortar'?'#eeab66':e.kind==='gate'?'#efb96f':'#b6b69a'} fillOpacity=".32" stroke={e.kind==='kill'?'#c9d4bc':'#f6d4a0'} strokeWidth=".04"/>}</g>)}
 {combat.enemies.map(e=>{const z=zombieCatalog.find(z=>z.id===e.kind)!;const r=e.kind==='brute'?.24:e.kind==='runner'?.14:.18;const color=e.kind==='brute'?'#ae8167':e.kind==='runner'?'#a0a47b':'#859e7b';return <g key={e.id} data-testid={'enemy-'+e.id} transform={`translate(${e.x} ${e.y})`}><ellipse cy=".15" rx={r*1.25} ry=".1" fill="#1d2825" opacity=".7"/><path d={`M${-r*.7} .16L${-r*.9} -.07 ${r*.9} -.07 ${r*.7} .16Z`} fill={color} stroke="#293d33" strokeWidth=".025"/><circle cy={-.13} r={r*.68} fill="#b5baa1" stroke="#2c4034" strokeWidth=".025"/><path d="M-.06 -.15h.035m.055 0h.035" stroke="#713e39" strokeWidth=".035" strokeLinecap="round"/><path d={`M${-r*.9} -.03l-.11 .13m${r*1.8+.11} -.13l.11 .13`} stroke={color} strokeWidth=".07" strokeLinecap="round"/><rect x={-r} y={-.34} width={r*2} height=".05" rx=".02" fill="#27332b"/><rect x={-r} y={-.34} width={r*2*e.hp/z.hp} height=".05" rx=".02" fill="#dd927b"/>{e.controlUntil>combat.elapsed&&<circle r={r*1.4} stroke="#92d6eb" strokeWidth=".025" strokeDasharray=".08 .04" fill="none"/>}</g>})}
 </svg>;
}
export function NightHUD({run,speed,onSpeed,onPause,onSettings,zoom,onZoomIn,onZoomOut,onReset,stalled,onRetry}:{run:Run;speed:1|2;onSpeed:(speed:1|2)=>void;onPause:()=>void;onSettings:()=>void;zoom:number;onZoomIn:()=>void;onZoomOut:()=>void;onReset:()=>void;stalled:boolean;onRetry:()=>void}){
 const combat=run.nightCombat,schedule=waveSchedule(run.day),killed=combat?combatTotals(combat.stats).killed:0;
 return <header className="deployment-hud night-hud" data-testid="night-hud">
 <div className="deployment-top"><strong>DAY {run.day}</strong><time>夜間</time><span className="deployment-money"><Voucher amount={run.money}/></span><button className="deployment-gear" aria-label="設定" onClick={onSettings}>⚙</button></div>
 <div className="night-status"><strong>第 {combat?.wave??0} / 3 波</strong><span>剩餘敵人 {schedule.length-killed} ・場上 {combat?.enemies.length??0}</span><progress aria-label="戰鬥進度" value={killed} max={schedule.length}/></div>
 <div className="night-controls"><button className="action" onClick={onPause}>{run.defensePaused?'繼續夜晚':'暫停夜晚'}</button><button className="action" aria-label="戰鬥速度" onClick={()=>onSpeed(speed===1?2:1)}>{speed}×</button><button className="action" aria-label="縮小戰場" disabled={zoom<=1} onClick={onZoomOut}>−</button><button className="action" aria-label="放大戰場" disabled={zoom>=2.5} onClick={onZoomIn}>＋</button><button className="action" onClick={onReset}>全景 {zoom.toFixed(2)}×</button></div>
 {run.defensePaused&&<p role="status" className="night-paused">已暫停，交易與移動停止；可查看設備及鏡頭。</p>}
 {stalled&&<button className="action" onClick={onRetry}>存檔失敗，重新嘗試戰鬥</button>}
 </header>;
}
