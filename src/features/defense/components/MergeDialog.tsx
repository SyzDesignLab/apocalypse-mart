import {useEffect,useRef,type PointerEvent,type MouseEvent} from 'react';
import {Voucher} from '../../../components/layout/Voucher';
import {gameScale} from '../../../components/layout/gameViewport';
import {canChooseEnhancement,enhancementIds,defenseStats,type MergePreview,type DefenseStats,type DefenseSpec} from '../../../domain/defense';
import {defenseCatalog,defenseSpec} from '../../../data/defense';
import {EquipmentArt} from './DeploymentArt';
import {rangeLabel} from './DeploymentDetails';
import './mergeDialog.css';

// A touch drag can leave Chromium's synthesized click suppressed when a native
// modal opens on pointerup. Require a fresh press on the actual action button;
// use its touch release directly, and consume the matching compatibility click.
function MergeAction({label,primary=false,disabled=false,onAction}:{label:string;primary?:boolean;disabled?:boolean;onAction:()=>void}){
 const press=useRef<{id:number;x:number;y:number;cancelled:boolean}|null>(null),touchClick=useRef(false);
 function down(e:PointerEvent<HTMLButtonElement>){
  touchClick.current=e.pointerType==='touch';
  press.current=touchClick.current&&e.isPrimary&&!disabled?{id:e.pointerId,x:e.clientX,y:e.clientY,cancelled:false}:null;
 }
 function move(e:PointerEvent<HTMLButtonElement>){const p=press.current;if(p?.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>8*gameScale())p.cancelled=true;}
 function cancel(){press.current=null;}
 function up(e:PointerEvent<HTMLButtonElement>){
  const p=press.current;press.current=null;
  if(!p||p.id!==e.pointerId||p.cancelled||disabled||Math.hypot(e.clientX-p.x,e.clientY-p.y)>8*gameScale())return;
  const r=e.currentTarget.getBoundingClientRect();
  if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)onAction();
 }
 function click(e:MouseEvent<HTMLButtonElement>){
  if(touchClick.current&&(e.detail!==0||('pointerType' in e.nativeEvent&&e.nativeEvent.pointerType==='touch'))){touchClick.current=false;return;}
  if(!disabled)onAction();
 }
 return <button type="button" className={'action'+(primary?' primary':'')} disabled={disabled} onPointerDown={down} onPointerMove={move} onPointerCancel={cancel} onLostPointerCapture={cancel} onPointerUp={up} onClick={click}>{label}</button>;
}

export function MergeDialog({plan,error,money,statsCatalog=defenseCatalog,onConfirm,onClose}:{plan:MergePreview;error:string;money:number;statsCatalog?:readonly DefenseSpec[];onConfirm:()=>void;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!d)return;d.showModal();return()=>{if(d.open)d.close();};},[]);
 const {material,main,upgraded,fee}=plan;
 const spec=main&&defenseSpec(main.type);
 const before=main&&defenseStats(main,statsCatalog),after=upgraded&&defenseStats(upgraded,statsCatalog);
 function stats(a:DefenseStats,b:DefenseStats){
  const n=(v:number)=>Number(v.toFixed(2));
  const rows:[string,string|number,string|number][]=[
   ['傷害',n(a.damage),n(b.damage)],['攻擊頻率',n(1000/a.intervalMs)+'/秒',n(1000/b.intervalMs)+'/秒'],
   ['射程',rangeLabel(a),rangeLabel(b)],
  ];
  if(a.armorPierce!==undefined&&b.armorPierce!==undefined)rows.push(['基礎穿甲',n(a.armorPierce*100)+'%',n(b.armorPierce*100)+'%']);
  if(a.blastRadius!==undefined&&b.blastRadius!==undefined)rows.push(['爆炸半徑',n(a.blastRadius)+'格',n(b.blastRadius)+'格']);
  if(a.slowPercent||b.slowPercent)rows.push(['移動緩速',a.slowPercent+'%',b.slowPercent+'%']);
  if(a.attackSlowPercent!==undefined&&b.attackSlowPercent!==undefined)rows.push(['攻速降低',a.attackSlowPercent+'%',b.attackSlowPercent+'%']);
  if(a.controlDurationMs!==undefined&&b.controlDurationMs!==undefined)rows.push(['控制時間',n(a.controlDurationMs/1000)+'秒',n(b.controlDurationMs/1000)+'秒']);
  return rows.map(([name,x,y])=><div className="merge-stat" key={name}><span>{name}</span><span>{x}</span><span aria-hidden="true">→</span><strong>{y}</strong></div>);
 }
 return <dialog ref={ref} aria-label="確認設備合成" data-testid="merge-dialog" className="defense-dialog merge-dialog" onCancel={e=>{e.preventDefault();onClose();}}>
  <h2>設備合成</h2>
  {material&&main&&upgraded&&spec&&fee!==undefined&&<>
   <div className="merge-units">
    <div><small>消耗設備・格 {material.slot}</small><EquipmentArt type={material.type}/><strong>{spec.name} Lv.1</strong></div>
    <span aria-hidden="true">＋</span>
    <div><small>主設備・格 {main.slot}</small><EquipmentArt type={main.type}/><strong>{spec.name} Lv.{main.level} → {upgraded.level}</strong></div>
   </div>
   <div className="merge-stats">{before&&after&&stats(before,after)}
    <div className="merge-stat"><span>耐久</span><span>{main.hp}/{spec.maxHp[main.level-1]}</span><span aria-hidden="true">→</span><strong>{upgraded.hp}/{spec.maxHp[upgraded.level-1]}</strong></div>
   </div>
   {enhancementIds(main).length>0&&<p>保留強化：{enhancementIds(main).map(id=>spec.enhancements.find(e=>e.id===id)?.name??id).join('、')}</p>}
   <p className="merge-milestone">{canChooseEnhancement(upgraded)?'解鎖特殊強化':'本次不解鎖特殊強化'}</p>
   <div className="merge-cost"><div><span>額外合成費</span><strong><Voucher amount={fee}/></strong></div><div><span>持有物資券</span><Voucher amount={money}/></div><div><span>合成後餘額</span><span className={!plan.ok?'merge-warning':undefined}><Voucher amount={money-fee}/></span></div></div>
  </>}
  {(!plan.ok||error)&&<p className="merge-warning" role="alert">{!plan.ok?plan.reason:error}</p>}
  <div className="merge-actions"><MergeAction label="取消合成" onAction={onClose}/><MergeAction label="確認合成" primary disabled={!plan.ok} onAction={onConfirm}/></div>
 </dialog>;
}
