import {Voucher} from '../../../components/layout/Voucher';
import {useFloatingWarnings} from '../../procurement/components/FloatingWarnings';
import {constructionOf,type BuildAction} from '../../../domain/construction';
import {storeMax,gateMax,yardSlots,upgradePrice,type BuildTarget} from '../../../config/construction';
import type {Run} from '../../../domain/session';
import './construction.css';
export function ConstructionPanel({run,notice,onConstruct,only}:{run:Run;notice:string;onConstruct:(a:BuildAction)=>void;only?:BuildTarget|'store'}){
 const b=constructionOf(run);
 const floating=useFloatingWarnings();
 const allowed=!run.finished&&(run.phase==='morning'||run.phase==='dusk');
 const rows:{target:BuildTarget;name:string;level:number;hp?:number;max?:number;detail:string}[]=[
 {target:'yard',name:'前院',level:b.yardLevel,detail:yardSlots(b.yardLevel)+' 格'},
 {target:'gate',name:'大門',level:b.gateLevel,hp:b.gateHp,max:gateMax(b.gateLevel),detail:'獨立防護耐久'},
 ];
 return <section className="panel construction-panel" aria-label="商店與土地建設">
 <h2>{only==='yard'?'擴建前院':only==='gate'?'升級大門':only==='store'?'商店耐久維修':'商店與土地建設'}</h2>
 {floating.layer}
 <p className="small">清晨及黃昏可建設與維修；不透支。戰鬥尚未接入。</p>
 {rows.filter(row=>!only||row.target===only).map(row=>{const price=upgradePrice(row.target,row.level);const missing=(row.max??0)-(row.hp??0);return <div key={row.target} className="construction-item">
 <h3>{row.name} Lv.{row.level}</h3><p>{row.detail}</p>
 {row.hp!==undefined&&<><p data-testid={row.target+'-hp'}>耐久 {row.hp} / {row.max}</p><progress value={row.hp} max={row.max} aria-label={row.name+'耐久'}/></>}
 {allowed&&price!==undefined&&<button type="button" className={'action'+(run.money<price?' purchase-blocked':'')} onClick={e=>{if(run.money<price){floating.show(e,['物資券不足']);return;}onConstruct({kind:'upgrade',target:row.target});}}>升級{row.name} <Voucher amount={price}/></button>}
 {price===undefined&&<p className="small">已達最高等級</p>}
 {allowed&&row.target!=='yard'&&missing>0&&<div className="repair-actions"><button className="action" onClick={()=>onConstruct({kind:'repair',target:row.target as 'store'|'gate',points:1})}>維修{row.name} 1 點</button><button className="action" onClick={()=>onConstruct({kind:'repair',target:row.target as 'store'|'gate',points:10})}>維修{row.name} 最多 10 點</button><button className="action" onClick={()=>onConstruct({kind:'repair',target:row.target as 'store'|'gate',points:'full'})}>完整維修{row.name} <Voucher amount={missing}/></button></div>}
 </div>;})}
 {(!only||only==='store')&&<div className="construction-item"><h3>商店耐久維修</h3><p data-testid="store-hp">耐久 {b.storeHp} / {storeMax(run.inventory.level)}</p><progress value={b.storeHp} max={storeMax(run.inventory.level)} aria-label="商店耐久"/>
 {allowed&&b.storeHp<storeMax(run.inventory.level)&&<div className="repair-actions"><button className="action" onClick={()=>onConstruct({kind:'repair',target:'store',points:1})}>維修商店 1 點</button><button className="action" onClick={()=>onConstruct({kind:'repair',target:'store',points:10})}>維修商店 最多 10 點</button><button className="action" onClick={()=>onConstruct({kind:'repair',target:'store',points:'full'})}>完整維修商店 <Voucher amount={(storeMax(run.inventory.level)-b.storeHp)}/></button></div>}</div>}
 {(!only||only==='yard')&&<div className="yard-grid" aria-label="前院建設格">{Array.from({length:yardSlots(3)},(_,i)=><div key={i} data-testid={'yard-cell-'+(i+1)} className={i<yardSlots(b.yardLevel)?'yard-cell':'yard-cell locked'}>{i<yardSlots(b.yardLevel)?i+1:'未解鎖'}</div>)}</div>}
 {(!only||only==='yard')&&<p className="small">固定六欄，每次擴建增加一排六格，保留原格編號。</p>}
 <p aria-live="polite">{notice}</p>
 </section>;
}
