import {useEffect,useRef} from 'react';
import {canChooseEnhancement,defenseStats,type DefenseAction,type DefenseUnit} from '../../../domain/defense';
import {defenseCatalog,defenseSpec} from '../../../data/defense';
export function EquipmentDialog({unit,mode,onClose,onAction}:{unit:DefenseUnit;mode:'remove'|'enhance';onClose:()=>void;onAction:(a:DefenseAction)=>boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!d)return;d.showModal();return()=>{if(d.open)d.close();};},[]);
 const spec=defenseSpec(unit.type),stats=defenseStats(unit,defenseCatalog),choice=canChooseEnhancement(unit);
 return <dialog ref={ref} className="defense-dialog" aria-label={mode==='remove'?'移除設備':'選擇特殊強化'} onCancel={e=>{e.preventDefault();onClose();}}>
 <h3>{mode==='remove'?'移除設備':'選擇特殊強化'}</h3>
 <p>{spec?.name} Lv.{unit.level}｜耐久 {unit.hp} / {spec?.maxHp[unit.level-1]}</p>
 {stats&&<div className="defense-stats" aria-label="原型屬性"><span>傷害 {stats.damage}</span><span>射程 {stats.range} 格</span><span>攻擊間隔 {stats.intervalMs} ms</span><span>減傷 {stats.resistancePercent}%</span><span>緩速 {stats.slowPercent}%</span></div>}
 {unit.enhancement&&<p data-testid="defense-enhancement">目前強化：{spec?.enhancements.find(e=>e.id===unit.enhancement)?.name}</p>}
 {choice&&<div className="defense-enhancements"><h4>每五級可免費選擇一項</h4><p className="small muted">原型規則：新選擇取代舊方向，不修復耐久。</p>
 {spec?.enhancements.map(e=><button type="button" className="action" key={e.id} onClick={()=>onAction({kind:'enhance',slot:unit.slot,enhancement:e.id})}>{e.name}｜{e.description}</button>)}
 </div>}
 {mode==='remove'&&<><p>確定要移除當前設備嗎？將返還 物資券 {Math.floor(unit.paidCost/2)}。</p><button type="button" className="action defense-remove" onClick={()=>onAction({kind:'sell',slot:unit.slot})}>確認移除</button></>}
 <button type="button" className="action" autoFocus onClick={onClose}>{mode==='remove'?'取消':'稍後選擇'}</button>
 </dialog>;
}
