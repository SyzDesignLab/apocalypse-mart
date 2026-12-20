import {Voucher} from '../../../components/layout/Voucher';
import {useLayoutEffect,useState,type RefObject} from 'react';
import type {DefenseStats} from '../../../domain/defense';
import {gateMax} from '../../../config/construction';
import {constructionOf} from '../../../domain/construction';
import type {Run} from '../../../domain/session';
import {defenseSpec} from '../../../data/defense';
import {EquipmentArt} from './DeploymentArt';

export const roles:Record<string,{role:string;description:string}>={
 'prototype-turret':{role:'單體輸出',description:'攻擊速度快，提供穩定的單體傷害。'},
 'mortar-tower':{role:'範圍輸出',description:'攻擊速度較慢，適合應付大量敵人。'},
 'shock-tower':{role:'控制輔助',description:'造成少量傷害，並降低敵人移動速度。'}
};
export function DeploymentHeader({run,onSettings}:{run:Run;onSettings:()=>void}){
 return <header className="deployment-hud" data-testid="deployment-hud">
  <div className="deployment-top"><strong>DAY {run.day}</strong><time>05:00 PM</time><span className="deployment-money" data-testid="deployment-money"><Voucher amount={run.money}/></span><button type="button" className="deployment-gear" aria-label="設定" onClick={onSettings}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 4v4l-3 4-3 1-1 3h-4l-1-3-3-1-3-4v-4l3-4 3-1z" fill="none" stroke="currentColor" strokeWidth="1.5"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg></button></div>
  <div className="deployment-threat" data-testid="deployment-threat">今晚威脅：尚未評估</div>
 </header>;
}
export function GateDurability({run,onRepair}:{run:Run;onRepair?:()=>void}){
 const b=constructionOf(run),max=gateMax(b.gateLevel);
 return <div className={"deployment-hp"+(onRepair?" night-repair-row":"")}><div className="deployment-hp-track" data-testid="deployment-gate-hp" role="meter" aria-label="大門耐久" aria-valuemin={0} aria-valuemax={max} aria-valuenow={b.gateHp}><span className="deployment-hp-fill" style={{width:Math.max(0,Math.min(100,b.gateHp/max*100))+'%'}}/><span>大門耐久 {Math.ceil(b.gateHp)}/{max}</span></div>{onRepair&&<button type="button" className="action night-repair-button" data-testid="night-gate-repair" disabled={run.defensePaused||run.finished||b.gateHp===max} onClick={onRepair}>維修大門</button>}</div>;
}
export function DeploymentDetails({type,stats:activeStats}:{type:string;stats?:DefenseStats}){
 const spec=defenseSpec(type),role=roles[type],stats=activeStats??spec?.stats[0];if(!spec||!role||!stats)return null;
 return <section className="deployment-details" data-testid="deployment-details" aria-label="設備詳情">
 <div className="deployment-detail-heading"><span className="deployment-detail-art"><EquipmentArt type={type}/></span><div><strong>{spec.name} Lv.1</strong><span className="deployment-detail-role">{role.role}・{role.description}</span></div><Voucher amount={spec.price}/></div>
 <div className="deployment-detail-stats"><span>傷害 {stats.damage}</span><span>耐久 {spec.maxHp[0]}</span><span>射程 {rangeLabel(stats)}</span><span>攻擊間隔 {(stats.intervalMs/1000).toFixed(1)} 秒</span><ExtraStats stats={stats}/></div>
 </section>;
}
export const rangeLabel=(stats:DefenseStats)=>stats.globalRange?'全地圖':stats.range+' 格';
export function ExtraStats({stats}:{stats:DefenseStats}){return <>
 {stats.targetMode&&<span>攻擊對象 {stats.targetMode==='single'?'單體':stats.targetMode==='area'?'範圍':'小範圍'}</span>}
 {stats.armorPierce!==undefined&&<span>基礎穿甲 {Number((stats.armorPierce*100).toFixed(1))}%</span>}
 {stats.blastRadius!==undefined&&<span>爆炸半徑 {Number(stats.blastRadius.toFixed(2))} 格</span>}
 {stats.slowPercent>0&&<span>移動緩速 {stats.slowPercent}%</span>}
 {stats.attackSlowPercent!==undefined&&<span>攻速降低 {stats.attackSlowPercent}%</span>}
 {stats.controlDurationMs!==undefined&&<span>控制時間 {stats.controlDurationMs/1000} 秒</span>}
 </>;}
type RangeGeometry={w:number;h:number;x:number;y:number;pitch:number};
export function DeploymentRange({slot,stats,world,grid,point}:{slot:number;stats:DefenseStats;world:RefObject<HTMLDivElement|null>;grid:RefObject<HTMLDivElement|null>;point:{x:number;y:number}|null}){
 const [geometry,setGeometry]=useState<RangeGeometry|null>(null);
 useLayoutEffect(()=>{
  const field=world.current,board=grid.current;if(!field||!board)return;
  const first=board.querySelector<HTMLElement>('[data-defense-slot="1"]'),second=board.querySelector<HTMLElement>('[data-defense-slot="2"]'),cell=board.querySelector<HTMLElement>('[data-defense-slot="'+slot+'"]');if(!first||!second||!cell)return;
  const update=()=>{const a=field.getBoundingClientRect(),b=first.getBoundingClientRect(),c=second.getBoundingClientRect(),d=cell.getBoundingClientRect(),pitch=c.left-b.left;if(pitch<=0||a.width<=0||a.height<=0)return;setGeometry({w:a.width/pitch,h:a.height/pitch,x:((point?.x??(d.left+d.width/2))-a.left)/pitch,y:((point?.y??(d.top+d.height/2))-a.top)/pitch,pitch});};
  update();const observer=new ResizeObserver(update);observer.observe(field);observer.observe(board);observer.observe(first);
  const scroll=field.parentElement;scroll?.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);
  return()=>{observer.disconnect();scroll?.removeEventListener('scroll',update);window.removeEventListener('resize',update);};
 },[slot,world,grid,point]);
 if(!geometry)return null;
 return <svg className="deployment-range" data-testid="deployment-range" data-slot={slot} data-mode={stats.globalRange?'global':'radius'} data-radius={stats.globalRange?undefined:stats.range} aria-hidden="true" viewBox={`0 0 ${geometry.w} ${geometry.h}`} preserveAspectRatio="none">
 {stats.globalRange?<rect x=".025" y=".025" width={Math.max(0,geometry.w-.05)} height={Math.max(0,geometry.h-.05)} fill="#b9dcdf" fillOpacity=".22" stroke="#e6f2ec" strokeWidth=".035" strokeDasharray=".10 .08"/>:<circle cx={geometry.x} cy={geometry.y} r={stats.range} fill="#b9dcdf" fillOpacity=".22" stroke="#e6f2ec" strokeWidth=".035" strokeDasharray=".10 .08"/>}
 </svg>;
}
