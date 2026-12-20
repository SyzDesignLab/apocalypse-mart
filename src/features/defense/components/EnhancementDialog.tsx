import {useEffect,useRef,useState} from 'react';
import {defenseSpec} from '../../../data/defense';
import {eligibleDefenseEnhancements,enhancementCategory,enhancementIds,replacementOptions,type DefenseAction,type DefenseSpec,type DefenseUnit} from '../../../domain/defense';
import {EquipmentArt} from './DeploymentArt';
import './enhancementDialog.css';

const labels={performance:'性能',element:'元素',mechanism:'機制'} as const;
const iconPaths={performance:'M13 2 5 13h6l-1 9 9-12h-6l1-8Z',element:'M12 2c1 6 7 9 7 14a7 7 0 0 1-14 0c0-5 5-8 7-14Z',mechanism:'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2m0-12-2 2M8 16l-2 2m6-8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z'} as const;
type Props={unit:DefenseUnit;catalog:readonly DefenseSpec[];night:boolean;onClose:()=>void;onChoose:(a:DefenseAction)=>{ok:boolean;reason:string}};
export function EnhancementDialog({unit,catalog,night,onClose,onChoose}:Props){
 const ref=useRef<HTMLDialogElement>(null),busy=useRef(false);
 const [selected,setSelected]=useState(''),[replace,setReplace]=useState(''),[error,setError]=useState('');
 useEffect(()=>{const modal=ref.current;if(!modal)return;modal.showModal();return()=>{if(modal.open)modal.close();};},[]);
 const spec=defenseSpec(unit.type),owned=enhancementIds(unit),legacy=unit.specials===undefined;
 const choices=eligibleDefenseEnhancements(unit,catalog),replacing=unit.pendingSpecial?.level===15||unit.pendingSpecial?.level===20;
 const removal=replacing&&selected?replacementOptions(unit,selected,catalog):[];
 const name=(id:string)=>spec?.enhancements.find(e=>e.id===id)?.name??id;
 const ready=choices.some(e=>e.id===selected)&&(!replacing||removal.includes(replace));
 function save(){
  if(!ready||busy.current)return;
  busy.current=true;
  const result=onChoose({kind:'enhance',slot:unit.slot,enhancement:selected,...(replacing?{replace}:{})});
  if(result.ok)onClose();else{setError(result.reason);busy.current=false;}
 }
 const slots=Array.from({length:legacy?1:4},(_,i)=>owned[i]);
 return <dialog ref={ref} className="enhancement-dialog" aria-label="選擇特殊強化" data-testid="enhancement-dialog" onCancel={e=>{e.preventDefault();onClose();}}>
  <header className="enhancement-heading">
   <div><span>SPECIAL ENHANCEMENT</span><h2>特殊強化</h2></div>
   <button type="button" className="action" aria-label="關閉特殊強化" onClick={onClose}>×</button>
  </header>
  <div className="enhancement-weapon"><EquipmentArt type={unit.type}/><div><strong>{spec?.name} Lv.{unit.level}</strong><small>{night?'選擇期間已暫停夜戰':'防禦設備強化'}</small></div></div>
  <p className="enhancement-mode">{legacy?'舊存檔保留這次強化機會。':replacing?'替換既有強化，不增加欄位。':'可選一項免費強化，不恢復耐久。'}</p>
  <ol className="enhancement-slots" aria-label="已使用的強化欄位">{slots.map((id,i)=><li key={i} data-removing={!!id&&id===(replacing?replace:legacy&&selected?owned[0]:null)}><small>欄 {i+1}</small>{id?name(id):'空欄'}</li>)}</ol>
  <div className="enhancement-choices" aria-label="強化選項">
   {choices.map(e=>{const cat=enhancementCategory(e);return <button type="button" className="enhancement-card" aria-pressed={e.id===selected} aria-label={e.name+'｜'+e.description} key={e.id} onClick={()=>{setSelected(e.id);setReplace('');setError('');}}>
     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={iconPaths[cat]}/></svg>
     <span><small>{labels[cat]}</small><strong>{e.name}</strong><span>{e.description}</span></span>
    </button>;})}
   {!choices.length&&<p role="status" data-testid="enhancement-empty">目前沒有有效選項。強化機會保留；這台設備必須完成選擇才可再次合成。</p>}
  </div>
  {replacing&&selected&&<div className="enhancement-replacement" aria-label="選擇要替換的強化"><strong>移除哪一項？</strong>{removal.map(id=><button type="button" className="action" key={id} aria-pressed={id===replace} onClick={()=>{setReplace(id);setError('');}}>移除 {name(id)}</button>)}</div>}
  {replace&&<p className="enhancement-warning">確認後會移除：{name(replace)}</p>}
  {legacy&&selected&&owned[0]&&<p className="enhancement-warning">確認後會移除：{name(owned[0])}</p>}
  {error&&<p role="alert" className="enhancement-warning">{error}</p>}
  <footer><button type="button" className="action" onClick={onClose}>稍後選擇</button><button type="button" className="action primary" onClick={save} disabled={!ready}>確認特殊強化</button></footer>
 </dialog>;
}
