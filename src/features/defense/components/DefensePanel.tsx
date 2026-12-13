import {useState} from 'react';
import {yardSlots} from '../../../config/construction';
import {defenseCatalog,defenseSpec} from '../../../data/defense';
import {defenseTransaction,type DefenseAction} from '../../../domain/defense';
import {defenseContextOf} from '../../../domain/defenseSession';
import type {Run} from '../../../domain/session';
import {useFloatingWarnings} from '../../procurement/components/FloatingWarnings';
import './defense.css';
type Order={type:string;slot:number};
type Props={run:Run;onDefense:(action:DefenseAction)=>{ok:boolean;reason:string};onPause:()=>void};
export function DefensePanel({run,onDefense,onPause}:Props){
 const context=defenseContextOf(run),board=context.board,slots=yardSlots(context.yardLevel);
 const [cart,setCart]=useState<Order[]>([]);
 const [selected,setSelected]=useState(1);
 const [kind,setKind]=useState<string>(defenseCatalog[0].type);
 const [target,setTarget]=useState(0);
 const [notice,setNotice]=useState('');
 const floating=useFloatingWarnings();
 const blocked=context.finished||context.paused;
 const unit=board.units.find(u=>u.slot===selected);
 const queued=cart.find(o=>o.slot===selected);
 const cost=cart.reduce((sum,o)=>sum+(defenseSpec(o.type)?.price??0),0);
 const preview=defenseTransaction(context,{kind:'purchase',orders:cart},defenseCatalog);
 const canBuy=preview.state!==context;
 const targetUnit=board.units.find(u=>u.slot===target);
 const action:DefenseAction={kind:targetUnit?'merge':'move',from:selected,to:target};
 const canTransfer=!!unit&&target>0&&!cart.some(o=>o.slot===target)&&defenseTransaction(context,action,defenseCatalog).state!==context;
 function execute(a:DefenseAction){const result=onDefense(a);setNotice(result.reason);return result.ok;}
 return <section className="panel defense-panel" aria-label="防禦設備">
 <h2>防禦設備｜原型</h2>
 <p className="small muted">暫定設備與數值，尚無殭屍、攻擊或正式強化效果。</p>
 {floating.layer}
 {run.phase==='night'&&<button className="action" onClick={onPause} disabled={context.finished}>{context.paused?'繼續夜晚':'暫停夜晚'}</button>}
 {context.paused&&<p role="status">已暫停，防禦交易及合成停止。</p>}
 <div className="defense-grid" aria-label="設備格位">{Array.from({length:15},(_,i)=>{
  const slot=i+1,u=board.units.find(x=>x.slot===slot),q=cart.find(x=>x.slot===slot);
  return <button key={slot} type="button" data-testid={'defense-slot-'+slot} className={'defense-cell'+(selected===slot?' selected':'')} aria-pressed={selected===slot} disabled={slot>slots} onClick={()=>{setSelected(slot);setTarget(0);}}>
  <span>{slot>slots?'未解鎖':slot}</span>{slot<=slots&&<><strong>{u?defenseSpec(u.type)?.name:q?'待購買':'空格'}</strong>{u&&<small>Lv.{u.level} · HP {u.hp}</small>}{q&&<small>{defenseSpec(q.type)?.name}</small>}</>}
  </button>;
 })}</div>
 <p>已選格位 {selected}</p>
 {unit?<div className="defense-controls">
 <p>{defenseSpec(unit.type)?.name} Lv.{unit.level}｜耐久 {unit.hp} / {defenseSpec(unit.type)?.maxHp[unit.level-1]}｜實付成本 ${unit.paidCost}</p>
 <button type="button" className="action" disabled={blocked} onClick={()=>{if(window.confirm('確定出售選取的設備？'))execute({kind:'sell',slot:selected});}}>出售設備 ${Math.floor(unit.paidCost/2)}</button>
 <label>目標格位 <select aria-label="目標格位" value={target} onChange={e=>setTarget(Number(e.target.value))}><option value={0}>請選擇</option>{Array.from({length:slots},(_,i)=>i+1).filter(n=>n!==selected&&!cart.some(o=>o.slot===n)).map(n=><option key={n} value={n}>{n} {board.units.some(u=>u.slot===n)?'有設備':'空格'}</option>)}</select></label>
 <button type="button" className="action" disabled={!canTransfer||blocked} onClick={()=>{if(execute(action)){setSelected(target);setTarget(0);}}}>{targetUnit?'合成設備':'移動設備'}</button>
 </div>:<div className="defense-controls">
 <label>設備種類 <select aria-label="設備種類" value={kind} onChange={e=>setKind(e.target.value)}>{defenseCatalog.map(s=><option key={s.type} value={s.type}>{s.name} ${s.price}</option>)}</select></label>
 <button type="button" className="action" disabled={blocked||!!queued||selected>slots} onClick={()=>setCart(old=>[...old,{type:kind,slot:selected}])}>加入防禦購物車</button>
 </div>}
 <div className="defense-cart"><h3>防禦購物車（{cart.length} 件）</h3>
 {cart.map(o=><div className="defense-cart-row" key={o.slot}><span>格 {o.slot} · {defenseSpec(o.type)?.name}</span><button className="action" disabled={blocked} aria-label={'移除格 '+o.slot+' 的設備'} onClick={()=>setCart(old=>old.filter(x=>x.slot!==o.slot))}>移除</button></div>)}
 <p className={cost>run.money&&cart.length?'finance-negative':undefined} data-testid="defense-cart-total">下訂金額 ${cost} / 持有 ${run.money}</p>
 <button type="button" className={'action primary'+(!canBuy&&cart.length?' purchase-blocked':'')} disabled={blocked||!cart.length} onClick={e=>{if(!canBuy){floating.show(e,[preview.reason]);setNotice(preview.reason);return;}if(execute({kind:'purchase',orders:cart}))setCart([]);}}>確認購買防禦設備</button>
 <p className="small muted">選購不扣款。離開此階段或重新整理會捨棄未付款購物車；已購買設備會存檔。</p>
 </div><p aria-live="polite" data-testid="defense-notice">{notice}</p>
 </section>;
}
