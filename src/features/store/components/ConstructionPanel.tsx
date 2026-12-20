import {useId} from 'react';
import {freePurchase,fundedRun} from '../../../domain/devSettings';
import {Voucher} from '../../../components/layout/Voucher';
import {useFloatingWarnings} from '../../procurement/components/FloatingWarnings';
import {constructionOf,gateRepairQuote,type BuildAction,type RepairPoints} from '../../../domain/construction';
import {constructionConfig,gateMax,gateReduction,yardSlots,yardMaxLevel,upgradePrice,type BuildTarget} from '../../../config/construction';
import type {Run} from '../../../domain/session';
import './construction.css';
export function ConstructionPanel({run,notice,onConstruct,only}:{run:Run;notice:string;onConstruct:(a:BuildAction)=>void;only?:BuildTarget|'repair'}){
 const b=constructionOf(run),repairId=useId(),free=freePurchase(run);
 const fundedMoney=fundedRun(run).money;
 const repairs:{request:RepairPoints;label:string}[]=[{request:1,label:'維修大門 1 點'},{request:10,label:'維修大門 最多 10 點'}];
 const affordable=gateRepairQuote(b,fundedMoney,'affordable'),full=gateRepairQuote(b,Number.MAX_SAFE_INTEGER,'full');
 if(affordable.points>10&&affordable.points<full.points)repairs.push({request:'affordable',label:'維修大門 可負擔上限'});
 repairs.push({request:'full',label:'完整維修大門'});
 const floating=useFloatingWarnings();
 const allowed=!run.finished&&(run.phase==='morning'||run.phase==='dusk');
 const repairAllowed=allowed||!run.finished&&!run.defensePaused&&run.phase==='night'&&only==='repair';
 const rows:{target:BuildTarget;name:string;level:number;hp?:number;max?:number;detail:string}[]=[
 {target:'yard',name:'前院',level:b.yardLevel,detail:yardSlots(b.yardLevel)+' 格'},
 {target:'gate',name:'大門',level:b.gateLevel,hp:b.gateHp,max:gateMax(b.gateLevel),detail:'獨立防護耐久・減傷 '+gateReduction(b.gateLevel)+'%'},
 ];
 return <section className="panel construction-panel" aria-label="商店與土地建設">
 <h2>{only==='yard'?'擴建前院':only==='gate'?'升級大門':only==='repair'?'大門維修':'商店與土地建設'}</h2>
 {floating.layer}
 <p className="small">清晨、黃昏可建設；大門可於夜間戰鬥中維修，不暫停戰鬥、不透支。</p>
 {rows.filter(row=>!only||row.target===(only==='repair'?'gate':only)).map(row=>{const price=upgradePrice(row.target,row.level);const missing=(row.max??0)-(row.hp??0);return <div key={row.target} className="construction-item">
 <h3>{row.name} Lv.{row.level}</h3><p>{row.detail}{row.target==='yard'&&price!==undefined?' → Lv.'+(row.level+1)+'・'+yardSlots(row.level+1)+' 格（+6 格）':''}</p>
 {row.hp!==undefined&&<><p data-testid={row.target+'-hp'}>耐久 {Math.ceil(row.hp)} / {row.max}</p><progress value={row.hp} max={row.max} aria-label={row.name+'耐久'}/></>}
 {allowed&&only!=='repair'&&price!==undefined&&<button type="button" className={'action'+(!freePurchase(run)&&run.money<price?' purchase-blocked':'')} onClick={e=>{if(!freePurchase(run)&&run.money<price){floating.show(e,['物資券不足']);return;}onConstruct({kind:'upgrade',target:row.target});}}>升級{row.name} <Voucher amount={price}/></button>}
 {row.target==='gate'&&only!=='repair'&&price!==undefined&&<p className="small">Lv.{row.level+1}：耐久上限 {row.max} → {gateMax(row.level+1)}・減傷 {gateReduction(row.level)}% → {gateReduction(row.level+1)}%（保留已損耐久）</p>}
 {only!=='repair'&&price===undefined&&<p className="small">已達最高等級</p>}
 {row.target==='gate'&&repairAllowed&&only!=='gate'&&<p className="small">每點耐久 <Voucher amount={constructionConfig.repairPerPoint}/></p>}{only==='repair'&&<p>持有 <Voucher amount={run.money}/></p>}
 {only==='repair'&&missing===0&&<p>耐久已滿</p>}
 {repairAllowed&&only!=='gate'&&row.target==='gate'&&missing>0&&<div className="repair-actions" aria-label="確認維修數量及費用">{repairs.map(({request,label},i)=>{
   const quote=gateRepairQuote(b,fundedMoney,request),display=quote.points>0?quote:gateRepairQuote(b,Number.MAX_SAFE_INTEGER,request);
   const id=repairId+'-'+i;
   return <button key={request} type="button" className={'action'+(quote.points<=0?' purchase-blocked':'')} aria-label={label} aria-describedby={id} onClick={e=>{
    if(quote.points<=0){floating.show(e,['物資券不足']);return;}
    onConstruct({kind:'repair',target:'gate',points:request,quote});
   }}><span>{label}</span><small id={id} data-testid={'gate-repair-quote-'+request}>修復 {display.points} 點 ・ <Voucher amount={free?0:display.price}/>{quote.points<=0?'（物資券不足）':''}</small></button>;
  })}</div>}
 </div>;})}
 {(!only||only==='yard')&&<div className="yard-grid" aria-label="前院建設格">{Array.from({length:yardSlots(yardMaxLevel)},(_,i)=><div key={i} data-testid={'yard-cell-'+(i+1)} className={i<yardSlots(b.yardLevel)?'yard-cell':'yard-cell locked'}>{i<yardSlots(b.yardLevel)?i+1:'未解鎖'}</div>)}</div>}
 {(!only||only==='yard')&&<p className="small">固定六欄，每次擴建增加一排六格，保留原格編號。</p>}
 <p aria-live="polite">{notice}</p>
 </section>;
}
