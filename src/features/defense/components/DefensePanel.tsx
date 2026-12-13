import {Voucher} from '../../../components/layout/Voucher';
import {useRef,useState,type MouseEvent,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {yardSlots} from '../../../config/construction';
import {defenseCatalog,defenseSpec} from '../../../data/defense';
import {canChooseEnhancement,defenseTransaction,type DefenseAction} from '../../../domain/defense';
import {defenseContextOf} from '../../../domain/defenseSession';
import type {Run} from '../../../domain/session';
import {useFloatingWarnings} from '../../procurement/components/FloatingWarnings';
import {EquipmentDialog} from './EquipmentDialog';
import './defense.css';
type Order={type:string;slot:number};
type Props={run:Run;onDefense:(action:DefenseAction)=>{ok:boolean;reason:string};onPause:()=>void};
type Drag={slot:number;pointerId:number;x:number;y:number;moved:boolean};
type Dialog={slot:number;mode:'remove'|'enhance'};
type Ghost={slot:number;x:number;y:number};
const equipmentIcon=(type:string)=>type==='prototype-turret'?'▣':'⬟';
export function DefensePanel({run,onDefense,onPause}:Props){
 const context=defenseContextOf(run),board=context.board,slots=yardSlots(context.yardLevel);
 const [cart,setCart]=useState<Order[]>([]);
 const [kind,setKind]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 const [ghost,setGhost]=useState<Ghost|null>(null);
 const [dialog,setDialog]=useState<Dialog|null>(null);
 const drag=useRef<Drag|null>(null),suppressClick=useRef(false),grid=useRef<HTMLDivElement>(null);
 const floating=useFloatingWarnings();
 const blocked=context.finished||context.paused;
 const cost=cart.reduce((sum,o)=>sum+(defenseSpec(o.type)?.price??0),0);
 const preview=defenseTransaction(context,{kind:'purchase',orders:cart},defenseCatalog);
 const canBuy=preview.state!==context;
 const dialogUnit=board.units.find(u=>u.slot===dialog?.slot);
 const ghostUnit=board.units.find(u=>u.slot===ghost?.slot);
 function cancelSelection(){setKind(null);setCart([]);setNotice('');}
 function selectKind(type:string){if(kind===type)cancelSelection();else{setKind(type);setNotice('');}}
 function execute(a:DefenseAction){const result=onDefense(a);setNotice(result.reason);return result.ok;}
 function clickCell(e:MouseEvent<HTMLButtonElement>,slot:number){
  if(suppressClick.current&&e.detail!==0){suppressClick.current=false;return;}
  if(blocked)return;
  const unit=board.units.find(u=>u.slot===slot);
  if(kind!==null){
   if(unit){floating.show(e,['當前位子不可重疊設備']);setNotice('當前位子不可重疊設備');return;}
   setCart(old=>old.some(o=>o.slot===slot)?old.filter(o=>o.slot!==slot):[...old,{slot,type:kind}]);return;
  }
  if(cart.some(o=>o.slot===slot)){setCart(old=>old.filter(o=>o.slot!==slot));return;}
  if(unit)setDialog({slot,mode:'remove'});
 }
 function pointerDown(e:PointerEvent<HTMLButtonElement>,slot:number){
  suppressClick.current=false;
  if(!e.isPrimary||e.button!==0||blocked||kind!==null||!board.units.some(u=>u.slot===slot))return;
  drag.current={slot,pointerId:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function pointerMove(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8)d.moved=true;
  if(d.moved)setGhost({slot:d.slot,x:e.clientX,y:e.clientY});
 }
 function clearDrag(e:PointerEvent<HTMLButtonElement>){
  if(drag.current?.pointerId!==e.pointerId)return;
  suppressClick.current=drag.current.moved;drag.current=null;setGhost(null);
 }
 function pointerUp(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8;
  drag.current=null;setGhost(null);suppressClick.current=moved;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(!moved||blocked||kind!==null)return;
  const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('[data-defense-slot]');
  if(!cell||!grid.current?.contains(cell)||cell.disabled)return;
  const to=Number(cell.dataset.defenseSlot);if(to===d.slot)return;
  if(cart.some(o=>o.slot===to)){setNotice('當前位子不可重疊設備');return;}
  const target=board.units.find(u=>u.slot===to);
  const action:DefenseAction={kind:target?'merge':'move',from:d.slot,to};
  const result=defenseTransaction(context,action,defenseCatalog);
  if(result.state===context){setNotice(result.reason);return;}
  if(execute(action)&&target){
   const merged=result.state.board.units.find(u=>u.slot===to);
   if(merged&&canChooseEnhancement(merged))setDialog({slot:to,mode:'enhance'});
  }
 }
 return <section className="panel defense-panel" aria-label="防禦設備">
 <h2>防禦設備｜原型</h2>
 <p className="small muted">選取下方設備後點格放置；取消選取後可拖曳合成，點擊已購買設備可移除。</p>
 {floating.layer}
 {ghost&&ghostUnit&&!blocked&&kind===null&&createPortal(<div className="defense-drag-ghost" data-testid="defense-drag-ghost" aria-hidden="true" style={{left:ghost.x,top:ghost.y}}><span className="defense-option-icon">{equipmentIcon(ghostUnit.type)}</span><strong>{defenseSpec(ghostUnit.type)?.name}</strong><small>Lv.{ghostUnit.level}</small></div>,document.body)}
 {run.phase==='night'&&<button className="action" onClick={onPause} disabled={context.finished}>{context.paused?'繼續夜晚':'暫停夜晚'}</button>}
 {context.paused&&<p role="status">已暫停，防禦交易及合成停止。</p>}
 <div ref={grid} className="defense-grid" aria-label="設備格位">{Array.from({length:15},(_,i)=>{
  const slot=i+1,u=board.units.find(x=>x.slot===slot),q=cart.find(x=>x.slot===slot);
  return <button key={slot} type="button" data-testid={'defense-slot-'+slot} data-defense-slot={slot}
   className={'defense-cell'+(q?' queued':'')+(u&&kind===null?' draggable':'')+(ghost?.slot===slot?' dragging':'')}
   aria-label={'格位 '+slot+(u?' '+defenseSpec(u.type)?.name+' Lv.'+u.level:q?' 待購買 '+defenseSpec(q.type)?.name:' 空格')}
   disabled={slot>slots||blocked} onClick={e=>clickCell(e,slot)}
   onPointerDown={e=>pointerDown(e,slot)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}>
   <span>{slot>slots?'未解鎖':slot}</span>{slot<=slots&&<>{(u||q)&&<span className="defense-grid-icon" aria-hidden="true">{equipmentIcon((u??q)!.type)}</span>}<strong>{u?defenseSpec(u.type)?.name:q?defenseSpec(q.type)?.name:'空格'}</strong>{u&&<small>Lv.{u.level} · HP {u.hp}</small>}{u?.enhancement&&<small>{defenseSpec(u.type)?.enhancements.find(e=>e.id===u.enhancement)?.name}</small>}{u&&canChooseEnhancement(u)&&<small>可選強化</small>}{q&&<small>待購買</small>}</>}
  </button>;
 })}</div>
 <div className="defense-palette" aria-label="設備種類">
 {defenseCatalog.map(s=><button type="button" key={s.type} data-testid={'defense-select-'+s.type} aria-pressed={kind===s.type} disabled={blocked} className={'defense-option'+(kind===s.type?' selected':'')} onClick={()=>selectKind(s.type)}>
 <span aria-hidden="true" className="defense-option-icon">{equipmentIcon(s.type)}</span><strong>{s.name}</strong><span><Voucher amount={s.price}/></span>
 </button>)}
 </div>
 <p className="small" data-testid="defense-mode">{kind?'配置模式：'+defenseSpec(kind)?.name:'一般操作模式'}</p>
 {kind&&<button className="action" disabled={blocked} onClick={cancelSelection}>取消選取設備</button>}
 <div className="defense-cart"><h3>待購買設備（{cart.length} 件）</h3>
 <p className={cost>run.money&&cart.length?'finance-negative':undefined} data-testid="defense-cart-total">下訂物資券 <Voucher amount={cost}/> / 持有 <Voucher amount={run.money}/></p>
 <button type="button" className={'action primary'+(!canBuy&&cart.length?' purchase-blocked':'')} disabled={blocked||!cart.length} onClick={e=>{if(!canBuy){floating.show(e,[preview.reason]);setNotice(preview.reason);return;}if(execute({kind:'purchase',orders:cart})){setCart([]);setKind(null);}}}>確認購買防禦設備</button>
 <p className="small muted">再點待購買格取消；取消選取會清空全部未付款配置。確認前不扣款。</p>
 </div><p aria-live="polite" data-testid="defense-notice">{notice}</p>
 {dialog&&dialogUnit&&!blocked&&<EquipmentDialog key={dialog.slot+'-'+dialog.mode} unit={dialogUnit} mode={dialog.mode} onClose={()=>setDialog(null)} onAction={a=>{const ok=execute(a);if(ok)setDialog(null);return ok;}}/>}
 </section>;
}
