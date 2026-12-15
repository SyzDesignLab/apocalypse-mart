import {Voucher} from '../../../components/layout/Voucher';
import {gateMax,storeMax,yardColumns} from '../../../config/construction';
import {constructionOf} from '../../../domain/construction';
import type {Run} from '../../../domain/session';
import {defenseSpec} from '../../../data/defense';
import {EquipmentArt} from './DeploymentArt';

const roles:Record<string,{role:string;description:string}>={
 'prototype-turret':{role:'單體輸出',description:'攻擊速度快，提供穩定的單體傷害。'},
 'mortar-tower':{role:'範圍輸出',description:'攻擊速度較慢，適合應付大量敵人。'},
 'shock-tower':{role:'控制輔助',description:'造成少量傷害，並降低敵人移動速度。'}
};
export function DeploymentHeader({run,onSettings}:{run:Run;onSettings:()=>void}){
 const b=constructionOf(run);
 return <header className="deployment-hud" data-testid="deployment-hud">
  <div className="deployment-top"><strong>DAY {run.day}</strong><time>05:00 PM</time><span className="deployment-money" data-testid="deployment-money"><Voucher amount={run.money}/></span><button type="button" className="deployment-gear" aria-label="設定" onClick={onSettings}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 4v4l-3 4-3 1-1 3h-4l-1-3-3-1-3-4v-4l3-4 3-1z" fill="none" stroke="currentColor" strokeWidth="1.5"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg></button></div>
  <div className="deployment-hp">{([{name:'商店',hp:b.storeHp,max:storeMax(run.inventory.level),id:'store'},{name:'大門',hp:b.gateHp,max:gateMax(b.gateLevel),id:'gate'}]).map(d=><div className="deployment-hp-track" key={d.id} data-testid={'deployment-'+d.id+'-hp'} role="meter" aria-label={d.name+'耐久'} aria-valuemin={0} aria-valuemax={d.max} aria-valuenow={d.hp}><span className="deployment-hp-fill" style={{width:Math.max(0,Math.min(100,d.hp/d.max*100))+'%'}}/><span>{d.name} {d.hp}/{d.max}</span></div>)}</div>
 </header>;
}
export function DeploymentDetails({type}:{type:string}){
 const spec=defenseSpec(type),role=roles[type],stats=spec?.stats[0];if(!spec||!role||!stats)return null;
 return <section className="deployment-details" data-testid="deployment-details" aria-label="設備詳情">
 <div className="deployment-detail-heading"><span className="deployment-detail-art"><EquipmentArt type={type}/></span><div><strong>{spec.name} Lv.1</strong><span className="deployment-detail-role">{role.role}・{role.description}</span></div><Voucher amount={spec.price}/></div>
 <div className="deployment-detail-stats"><span>傷害 {stats.damage}</span><span>耐久 {spec.maxHp[0]}</span><span>射程 {stats.range} 格</span><span>攻擊間隔 {(stats.intervalMs/1000).toFixed(1)} 秒</span>{stats.slowPercent>0&&<span>緩速 {stats.slowPercent}%</span>}</div>
 </section>;
}
export function DeploymentRange({slot,slots,range}:{slot:number;slots:number;range:number}){
 return <svg className="deployment-range" data-testid="deployment-range" aria-hidden="true" viewBox={`0 0 ${yardColumns} ${slots/yardColumns}`} preserveAspectRatio="none"><circle cx={(slot-1)%yardColumns+.5} cy={Math.floor((slot-1)/yardColumns)+.5} r={range} fill="#b9dcdf" fillOpacity=".22" stroke="#e6f2ec" strokeWidth=".035" strokeDasharray=".10 .08"/></svg>;
}
