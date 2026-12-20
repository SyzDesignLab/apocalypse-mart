import {useState} from 'react';
import {canChooseEnhancement,defenseRefund,defenseStats,enhancementIds,nextEnhancementLevel,type DefenseAction,type DefenseUnit,type DefenseSpec} from '../../../domain/defense';
import {defenseCatalog,defenseSpec} from '../../../data/defense';
import type {Phase} from '../../../domain/session';
import {EquipmentArt} from './DeploymentArt';
import {ExtraStats,rangeLabel,roles} from './DeploymentDetails';
export function EquipmentDialog({unit,phase,onEnhance,onClose,onAction,readOnly=false,statsCatalog=defenseCatalog}:{unit:DefenseUnit;phase:Phase;readOnly?:boolean;statsCatalog?:readonly DefenseSpec[];onEnhance:()=>void;onClose:()=>void;onAction:(a:DefenseAction)=>boolean}){
 const [selling,setSelling]=useState(false);
 const spec=defenseSpec(unit.type),stats=defenseStats(unit,statsCatalog),choice=canChooseEnhancement(unit);
 const next=nextEnhancementLevel(unit),owned=enhancementIds(unit);
 const refund=defenseRefund(unit,phase);
 return <section role="dialog" aria-label="設備詳情" data-testid="equipment-info" className="equipment-info" onKeyDown={e=>{if(e.key==='Escape'){if(selling)setSelling(false);else onClose();}}}>
 <header><span className="equipment-info-art"><EquipmentArt type={unit.type}/></span><div><strong>{spec?.name} Lv.{unit.level}</strong><small>{roles[unit.type]?.role??'舊式設備'}</small></div><button type="button" aria-label="關閉設備詳情" onClick={onClose}>×</button></header>
 {stats&&<div className="equipment-info-stats" aria-label="設備屬性"><span>傷害 <strong>{Number(stats.damage.toFixed(2))}</strong></span><span>射程 <strong>{rangeLabel(stats)}</strong></span><span>攻擊間隔 <strong>{Number((stats.intervalMs/1000).toFixed(3))} 秒</strong></span><span>下次特殊強化 <strong>{next===undefined?'已達上限':'Lv.'+next}</strong></span><span>耐久 <strong>{unit.hp} / {spec?.maxHp[unit.level-1]}</strong></span>{stats.resistancePercent>0&&<span>減傷 {stats.resistancePercent}%</span>}<ExtraStats stats={stats}/></div>}
 {owned.length>0&&<p data-testid="defense-enhancement">目前強化：{owned.map(id=>spec?.enhancements.find(e=>e.id===id)?.name??id).join('、')}</p>}
 {choice&&(!readOnly||unit.specials!==undefined)&&<button type="button" className="action" onClick={onEnhance}>選擇特殊強化</button>}
 {!readOnly&&(selling?<div className="equipment-sale-confirm"><p>確定出售設備？將返還 {refund} 物資券。</p><button type="button" className="action" onClick={()=>onAction({kind:'sell',slot:unit.slot})}>確認移除</button><button type="button" className="action" onClick={()=>setSelling(false)}>取消出售</button></div>:<button type="button" className="equipment-sell" onClick={()=>setSelling(true)}>出售設備・{refund} 物資券</button>)}
 {readOnly&&<p className="small">暫停中，可查看設備與處理待選強化。</p>}
 
 </section>;
}
