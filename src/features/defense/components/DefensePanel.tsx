import {fundedRun,freePurchase,type TestSpeed} from '../../../domain/devSettings';
import {gameScale,gameRoot,localPoint} from '../../../components/layout/gameViewport';
import {AudioSettingsButton} from '../../../components/layout/AudioSettings';
import {Voucher} from '../../../components/layout/Voucher';
import {useEffect,useLayoutEffect,useRef,useState,type MouseEvent,type PointerEvent,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {gateMax,upgradePrice,yardSlots,yardMaxLevel,yardRows} from '../../../config/construction';
import {defenseCatalog,deploymentCatalog,defenseSpec} from '../../../data/defense';
import {canChooseEnhancement,enhancementIds,defenseStats,defenseTransaction,previewDefenseMerge,type DefenseAction} from '../../../domain/defense';
import {defenseContextOf} from '../../../domain/defenseSession';
import type {Run} from '../../../domain/session';
import {useFloatingWarnings} from '../../procurement/components/FloatingWarnings';
import {EquipmentDialog} from './EquipmentDialog';
import {EnhancementDialog} from './EnhancementDialog';
import {MergeDialog} from './MergeDialog';
import {ConstructionPanel} from '../../store/components/ConstructionPanel';
import {constructionOf,type BuildAction} from '../../../domain/construction';
import {DeploymentDetails,DeploymentHeader,DeploymentRange,GateDurability} from './DeploymentDetails';
import {EquipmentArt,StoreExterior,BreachedStoreExterior,GateArt} from './DeploymentArt';
import './defense.css';
import './deployment.css';
import './nightCombat.css';
import {NightBattleArt,NightHUD,useNightBattleGeometry} from './NightBattleArt';
import {battleDefenseCatalog} from '../../../domain/nightCombat';
import {useNightCamera} from './useNightCamera';
type Order={type:string;slot:number};
type Props={run:Run;onDefense:(action:DefenseAction)=>{ok:boolean;reason:string};onPause:(paused?:boolean)=>boolean;onEnhancementOpen?:(open:boolean)=>void;onBreachComplete?:()=>void;onConstruct?:(a:BuildAction)=>void;buildNotice?:string;onAdvance?:()=>void;onMenu?:()=>void;combatSpeed?:TestSpeed;onCombatSpeed?:(speed:TestSpeed)=>void;combatStalled?:boolean;onRetryCombat?:()=>void};
type Drag={slot:number;pointerId:number;x:number;y:number;moved:boolean};
type Dialog={slot:number};
type Ghost={slot:number;x:number;y:number};
const equipmentIcon=(type:string)=><EquipmentArt type={type}/>;
export function DefensePanel({run,onDefense,onPause,onEnhancementOpen,onBreachComplete,onConstruct,buildNotice='',onAdvance,onMenu,combatSpeed=1,onCombatSpeed=()=>{},combatStalled=false,onRetryCombat=()=>{}}:Props){
 const dusk=run.phase==='dusk',night=run.phase==='night',deployment=dusk||night,statsCatalog=battleDefenseCatalog(night?run.nightCombat:undefined);
 const [menu,setMenu]=useState<'settings'|'gate'|'yard'|'repair'|'finish'|null>(null);
 const breachAttack=onBreachComplete!==undefined;
 const menuRef=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=menuRef.current;if(!menu||!d||breachAttack)return;d.showModal();return()=>{if(d.open)d.close();};},[menu,breachAttack]);
 useEffect(()=>{
  if(!onBreachComplete)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  if(motion.matches){onBreachComplete();return;}
  const timer=window.setTimeout(onBreachComplete,2900);
  const reduce=(event:MediaQueryListEvent)=>{if(event.matches)onBreachComplete();};
  motion.addEventListener('change',reduce);
  return()=>{window.clearTimeout(timer);motion.removeEventListener('change',reduce);};
 },[onBreachComplete]);
 const context=defenseContextOf(fundedRun(run)),board=context.board,slots=yardSlots(context.yardLevel);
 const [cart,setCart]=useState<Order[]>([]);
 const [kind,setKind]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 useEffect(()=>{if(!deployment||!notice)return;const timer=window.setTimeout(()=>setNotice(''),2400);return()=>window.clearTimeout(timer);},[deployment,notice]);
 const [ghost,setGhost]=useState<Ghost|null>(null);
 const [heldSlot,setHeldSlot]=useState<number|null>(null);
 const [previewSlot,setPreviewSlot]=useState<number|null>(null);
 const [hoverSlot,setHoverSlot]=useState<number|null>(null);
 const world=useRef<HTMLDivElement>(null);
 const [dialog,setDialog]=useState<Dialog|null>(null);
 const [specialSlot,setSpecialSlot]=useState<number|null>(null);
 const specialUnit=board.units.find(u=>u.slot===specialSlot);
 const showingSpecial=!!specialUnit&&canChooseEnhancement(specialUnit)&&!breachAttack&&!context.finished;
 useLayoutEffect(()=>{
  if(!showingSpecial||!night)return;
  onEnhancementOpen?.(true);
  return()=>onEnhancementOpen?.(false);
 },[showingSpecial,night,onEnhancementOpen]);
 function openSpecial(slot:number){if(night)onEnhancementOpen?.(true);setDialog(null);setSpecialSlot(slot);}
 function closeSpecial(){if(night)onEnhancementOpen?.(false);setSpecialSlot(null);}
 const [merge,setMerge]=useState<{from:number;to:number}|null>(null);
 const mergeLock=useRef(false);
 const [mergeError,setMergeError]=useState("");
 const mergePreview=merge?previewDefenseMerge(defenseContextOf(run),merge.from,merge.to,statsCatalog):null;
 const drag=useRef<Drag|null>(null),suppressClick=useRef(false),grid=useRef<HTMLDivElement>(null);
 const stage=useRef<HTMLDivElement>(null),shop=useRef<HTMLDivElement>(null);
 const camera=useNightCamera(night,stage,()=>{drag.current=null;suppressClick.current=true;setGhost(null);setHeldSlot(null);});
 const resetCamera=camera.reset;
 useLayoutEffect(()=>{
  if(!breachAttack||!stage.current||!shop.current)return;
  const frame=stage.current.getBoundingClientRect(),store=shop.current.getBoundingClientRect();
  const x=(store.left+store.right)/2,y=(store.top+store.bottom)/2;
  // Keep the player's framing unless their camera was looking away from the
  // shop. Reveal it with the existing full-map control instead of a new scene.
  if(x<frame.left||x>frame.right||y<frame.top||y>frame.bottom)resetCamera();
 },[breachAttack,resetCamera]);
 const nightGeometry=useNightBattleGeometry(night,world,grid,camera.zoom);
 // Fit the yard AND the fixed-height storefront, gate and street at 1×.
 const rows=yardRows(context.yardLevel);
 const pitch=Math.max(18,Math.min((camera.size.width-14)/6,(camera.size.height-195)/rows,(camera.size.height-130)/(rows+2)));
 const worldStyle=night?{zoom:camera.zoom,width:camera.size.width+'px',minHeight:camera.size.height+'px','--yard-width':(pitch*6+10)+'px','--night-pitch':pitch+'px'} as CSSProperties:undefined;
 const floating=useFloatingWarnings();
 const blocked=context.finished||context.paused;
 const cost=cart.reduce((sum,o)=>sum+(defenseSpec(o.type)?.price??0),0);
 const preview=defenseTransaction(context,{kind:'purchase',orders:cart},defenseCatalog);
 const canBuy=preview.state!==context;
 const dialogUnit=board.units.find(u=>u.slot===dialog?.slot);
 const ghostUnit=board.units.find(u=>u.slot===ghost?.slot);
 const construction=constructionOf(run),selectedSpec=kind?defenseSpec(kind):undefined;
 const rangeSlot=context.paused?(dialogUnit?.slot??null):kind!==null?(hoverSlot??previewSlot):(heldSlot??dialogUnit?.slot??null);
 const rangeUnit=kind===null||context.paused?board.units.find(u=>u.slot===rangeSlot):undefined;
 const rangeType=rangeSlot!==null&&!context.paused?(cart.find(o=>o.slot===rangeSlot)?.type??kind):null;
 const rangeStats=rangeUnit?defenseStats(rangeUnit,statsCatalog):rangeType?statsCatalog.find(s=>s.type===rangeType)?.stats?.[0]:undefined;
 const visibleRange=!context.finished&&(!context.paused||!!dialogUnit)&&!menu&&rangeSlot!==null&&rangeStats!==undefined;
 useEffect(()=>{if(!deployment||!dialog)return;grid.current?.querySelector('[data-defense-slot="'+dialog.slot+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});},[deployment,dialog]);
 function finish(e:MouseEvent<HTMLButtonElement>){if(cart.length){floating.show(e,['請先確認購買或取消選取設備']);setNotice('請先確認購買或取消選取設備');return;}setDialog(null);setMenu('finish');}
 function cancelSelection(){setKind(null);setCart([]);setNotice('');setHoverSlot(null);setPreviewSlot(null);}
 function selectKind(type:string){setDialog(null);setHoverSlot(null);setPreviewSlot(null);if(kind===type)cancelSelection();else{setKind(type);setNotice('');}}
 function execute(a:DefenseAction){const result=onDefense(a);setNotice(result.reason);return result.ok;}
 function clickCell(e:MouseEvent<HTMLButtonElement>,slot:number){
  if(suppressClick.current&&e.detail!==0){suppressClick.current=false;return;}
  if(context.finished)return;
  const unit=board.units.find(u=>u.slot===slot);
  if(context.paused){if(unit)setDialog({slot});return;}
  if(kind!==null){
   if(unit){floating.show(e,['當前位子不可重疊設備']);setNotice('當前位子不可重疊設備');return;}
   const removing=cart.some(o=>o.slot===slot);setHoverSlot(null);setPreviewSlot(removing?null:slot);setCart(old=>removing?old.filter(o=>o.slot!==slot):[...old,{slot,type:kind}]);return;
  }
  if(cart.some(o=>o.slot===slot)){setCart(old=>old.filter(o=>o.slot!==slot));return;}
  if(unit)setDialog({slot});else setDialog(null);
 }
 function pointerDown(e:PointerEvent<HTMLButtonElement>,slot:number){
  suppressClick.current=false;
  if(!e.isPrimary||e.button!==0||blocked||kind!==null||!board.units.some(u=>u.slot===slot))return;
  drag.current={slot,pointerId:e.pointerId,x:e.clientX,y:e.clientY,moved:false};setHeldSlot(slot);
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function pointerMove(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8*gameScale())d.moved=true;
  if(d.moved){setDialog(null);setGhost({slot:d.slot,x:e.clientX,y:e.clientY});}
 }
 function clearDrag(e:PointerEvent<HTMLButtonElement>){
  if(drag.current?.pointerId!==e.pointerId)return;
  suppressClick.current=drag.current.moved;drag.current=null;setGhost(null);setHeldSlot(null);
 }
 function pointerUp(e:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
  const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8*gameScale();
  drag.current=null;setGhost(null);setHeldSlot(null);suppressClick.current=moved;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(!moved||blocked||kind!==null)return;
  const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('[data-defense-slot]');
  if(!cell||!grid.current?.contains(cell)||cell.disabled)return;
  const to=Number(cell.dataset.defenseSlot);if(to===d.slot)return;
  if(cart.some(o=>o.slot===to)){setNotice('當前位子不可重疊設備');return;}
  const target=board.units.find(u=>u.slot===to);
  const action:DefenseAction={kind:target?'merge':'move',from:d.slot,to};
  if(target){
   const plan=previewDefenseMerge(defenseContextOf(run),d.slot,to,statsCatalog);
   if(!plan.ok&&plan.fee===undefined){setNotice(plan.reason);return;}
   mergeLock.current=false;setMergeError("");setDialog(null);setMerge({from:d.slot,to});return;
  }
  execute(action);
 }
 function confirmMerge(){
  if(!merge||!mergePreview?.ok||mergeLock.current)return;
  mergeLock.current=true;
  const result=onDefense({kind:'merge',...merge});setNotice(result.reason);
  if(result.ok){
   if(canChooseEnhancement(mergePreview.upgraded))openSpecial(merge.to);
   setMerge(null);
  }else{mergeLock.current=false;setMergeError(result.reason);}
 }
 const gateHit=night?run.nightCombat?.effects.filter(e=>e.kind==='gateDamage').at(-1):undefined;
 return <><section inert={breachAttack} className={deployment?"defense-panel deployment-scene"+(night?" night-scene":""):"panel defense-panel"} aria-label="防禦設備" data-testid={night?"night-scene":deployment?"deployment-scene":undefined}>
 {!deployment&&<><h2>防禦設備｜原型</h2><p className="small muted">選取下方設備後點格放置；取消選取後可拖曳合成，點擊已購買設備可移除。</p></>}
 {dusk&&<DeploymentHeader run={run} onSettings={()=>{setDialog(null);setMenu('settings');}}/>}
 {night&&<NightHUD run={run} speed={combatSpeed} onSpeed={onCombatSpeed} onPause={onPause} onSettings={()=>{if(onPause(true)){setDialog(null);setMenu('settings');}}} zoom={camera.zoom} onReset={camera.reset} stalled={combatStalled} onRetry={onRetryCombat}/>}
 {floating.layer}
 {ghost&&ghostUnit&&!breachAttack&&!blocked&&kind===null&&createPortal(<div className="defense-drag-ghost" data-testid="defense-drag-ghost" aria-hidden="true" style={{left:localPoint(ghost.x,ghost.y).x,top:localPoint(ghost.x,ghost.y).y}}><span className="defense-option-icon">{equipmentIcon(ghostUnit.type)}</span><strong>{defenseSpec(ghostUnit.type)?.name}</strong><small>Lv.{ghostUnit.level}</small></div>,gameRoot())}
 <div ref={stage} className={deployment?"deployment-stage"+(night?" night-stage":""):"defense-stage"} {...(night?camera.handlers:{})}><div ref={world} style={worldStyle} className={deployment?"deployment-world":"defense-world"}>{deployment&&<div ref={shop} className="deployment-shop">{breachAttack?<div className="night-shop-attack" data-testid="night-shop-attack"><div className="night-shop-intact"><StoreExterior/></div><div className="night-shop-damaged" data-testid="night-shop-damaged"><BreachedStoreExterior/></div><span className="night-shop-flash" data-testid="breach-flash" aria-hidden="true"/></div>:<StoreExterior/>}</div>}<div className={deployment?"deployment-yard":"defense-yard"}><div className="deployment-grid-wrap"><div ref={grid} className="defense-grid" aria-label="設備格位">{Array.from({length:deployment?slots:yardSlots(yardMaxLevel)},(_,i)=>{
  const slot=i+1,u=board.units.find(x=>x.slot===slot),q=cart.find(x=>x.slot===slot);
  return <button key={slot} type="button" data-testid={'defense-slot-'+slot} data-defense-slot={slot} data-camera-equipment-drag={!blocked&&kind===null&&!!u}
   className={'defense-cell'+(q?' queued':'')+(u&&kind===null?' draggable':'')+(ghost?.slot===slot?' dragging':'')}
   aria-label={'格位 '+slot+(u?' '+defenseSpec(u.type)?.name+' Lv.'+u.level:q?' 待購買 '+defenseSpec(q.type)?.name:' 空格')}
   disabled={slot>slots||context.finished||context.paused&&!u} onClick={e=>clickCell(e,slot)}
   onPointerEnter={e=>{if(e.pointerType==="mouse"&&kind&&!u&&!blocked&&slot<=slots)setHoverSlot(slot);}} onPointerLeave={()=>setHoverSlot(old=>old===slot?null:old)} onPointerDown={e=>pointerDown(e,slot)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}>
   <span className={deployment?'deployment-cell-index':undefined}>{slot>slots?'未解鎖':slot}</span>{slot<=slots&&<>{(u||q||(kind&&hoverSlot===slot))&&<span className={"defense-grid-icon"+(!u?" defense-preview-art":"")} aria-hidden="true">{equipmentIcon(u?.type??q?.type??kind!)}</span>}<strong className={deployment?"deployment-cell-name":undefined}>{u?defenseSpec(u.type)?.name:q?defenseSpec(q.type)?.name:'空格'}</strong>{u&&<small>Lv.{u.level}{!deployment&&' · HP '+u.hp}</small>}{u&&enhancementIds(u).length>0&&<small>{enhancementIds(u).length===1?defenseSpec(u.type)?.enhancements.find(e=>e.id===enhancementIds(u)[0])?.name:enhancementIds(u).length+' 項強化'}</small>}{u&&canChooseEnhancement(u)&&<small>可選強化</small>}{q&&<small>待購買</small>}</>}
  </button>;
 })}</div></div>{deployment&&<div className={'deployment-gate'+(construction.gateHp===0?' gate-broken':'')}><div key={gateHit?.at??"idle"} className={gateHit?"gate-art gate-art-hit":"gate-art"} data-testid="gate-art" data-hit={gateHit?.at}><GateArt/></div>{dusk&&<button type="button" className="deployment-gate-repair" data-testid="deployment-gate-repair" aria-label="維修大門" aria-haspopup="dialog" disabled={blocked} onClick={()=>{setDialog(null);setMenu('repair');}}>{construction.gateHp<gateMax(construction.gateLevel)&&<span className="gate-repair-wrench" data-testid="gate-repair-wrench" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 4a6 6 0 0 0-7 7L2 17l5 5 6-6a6 6 0 0 0 7-8l-4 4-4-4z" fill="currentColor"/></svg></span>}</button>}</div>}</div>{deployment&&<div className="deployment-street" data-testid="deployment-street" aria-label="門外街道"><svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-hidden="true"><path d="M2 18L27 22 45 15 60 18M300 30l-19 9-14-4M68 69l20-8 8 7m137-12 15 8 23-6" fill="none" stroke="#747c70" strokeWidth="1.2"/><path d="M0 3H320M0 86H320" stroke="#a4a795" strokeWidth="2"/></svg></div>}{run.devSettings?.showRange&&board.units.filter(u=>u.hp>0).map(u=>{const stats=defenseStats(u,statsCatalog);return stats&&<DeploymentRange key={'test-range-'+u.slot} slot={u.slot} stats={stats} world={world} grid={grid} point={null}/>;})}{visibleRange&&<DeploymentRange slot={rangeSlot!} stats={rangeStats!} world={world} grid={grid} point={ghost}/>} {night&&<NightBattleArt combat={run.nightCombat} geometry={nightGeometry} day={run.day} rows={rows} settings={run.devSettings}/>}</div></div>
 {deployment&&<GateDurability run={run} onRepair={night?()=>{setDialog(null);setMenu("repair");}:undefined}/>}
 <p className={deployment?"deployment-hidden":"small"} data-testid="defense-mode">{kind?'配置模式：'+defenseSpec(kind)?.name:'一般操作模式'}</p>
 {!deployment&&kind&&<button className="action" disabled={blocked} onClick={cancelSelection}>取消選取設備</button>}
 <div className={deployment&&!kind?"defense-cart deployment-hidden":"defense-cart"}><h3>待購買設備（{cart.length} 件）</h3>
 {deployment&&selectedSpec&&<DeploymentDetails type={selectedSpec.type} stats={statsCatalog.find(s=>s.type===selectedSpec.type)?.stats?.[0]}/>}
 <p className={!freePurchase(run)&&cost>run.money&&cart.length?'finance-negative':undefined} data-testid="defense-cart-total">下訂 <Voucher amount={cost}/> / 持有 <Voucher amount={run.money}/></p>
 <button type="button" className={'action primary'+(!canBuy&&cart.length?' purchase-blocked':'')} disabled={blocked||!cart.length} onClick={e=>{if(!canBuy){floating.show(e,[preview.reason]);setNotice(preview.reason);return;}if(execute({kind:'purchase',orders:cart})){setCart([]);setKind(null);setHoverSlot(null);setPreviewSlot(null);}}}>確認購買防禦設備</button>
 {deployment&&kind&&<button className="action" disabled={blocked} onClick={cancelSelection}>取消選取設備</button>}
 <p className="small muted">再點待購買格取消；取消選取會清空全部未付款配置。確認前不扣款。</p>
 </div>
 {merge&&mergePreview&&!context.finished&&!breachAttack&&<MergeDialog plan={mergePreview} error={mergeError} money={run.money} statsCatalog={statsCatalog} onConfirm={confirmMerge} onClose={()=>setMerge(null)}/> }
 {dialog&&dialogUnit&&!context.finished&&<EquipmentDialog phase={run.phase} statsCatalog={statsCatalog} readOnly={context.paused} key={dialog.slot} unit={dialogUnit} onEnhance={()=>openSpecial(dialogUnit.slot)} onClose={()=>setDialog(null)} onAction={a=>{const ok=execute(a);if(ok)setDialog(null);return ok;}}/>}
 {showingSpecial&&<EnhancementDialog key={specialUnit.slot+'-'+specialUnit.level} unit={specialUnit} catalog={statsCatalog} night={night} onClose={closeSpecial} onChoose={onDefense}/>}
 <div className="defense-palette" aria-label="設備種類">
 {deploymentCatalog.map(s=><button type="button" key={s.type} data-testid={'defense-select-'+s.type} aria-pressed={kind===s.type} disabled={blocked} className={'defense-option'+(kind===s.type?' selected':'')} onClick={()=>selectKind(s.type)}>
 <span aria-hidden="true" className="defense-option-icon">{equipmentIcon(s.type)}</span><strong>{s.name}</strong><span className="deployment-price"><Voucher amount={s.price}/></span>
 </button>)}
 {dusk&&<>{(["gate","yard"] as const).map(target=><button key={target} type="button" className="defense-option" data-testid={"deployment-"+target} aria-label={target==="gate"?"開啟大門升級":"開啟前院擴建"} aria-describedby={"deployment-price-"+target} aria-haspopup="dialog" onClick={()=>{setDialog(null);setMenu(target);}}><span className="defense-option-icon"><EquipmentArt type={target}/></span><strong>{target==="gate"?"升級大門":"擴建前院"}</strong><small className="deployment-level">Lv.{target==="gate"?construction.gateLevel:construction.yardLevel}</small><span className="deployment-price" id={"deployment-price-"+target}>{upgradePrice(target,target==="gate"?construction.gateLevel:construction.yardLevel)===undefined?"已滿級":<Voucher amount={upgradePrice(target,target==="gate"?construction.gateLevel:construction.yardLevel)!}/>}</span></button>)}</>}
 </div>
 {dusk&&<button type="button" className="deployment-finish" disabled={blocked} onClick={finish}>部署完成</button>}
 <p className={deployment?(!notice?"deployment-hidden":"deployment-notice"):undefined} aria-live="polite" data-testid="defense-notice">{notice}</p>
 {menu&&deployment&&!breachAttack&&<dialog ref={menuRef} className={"defense-dialog deployment-dialog"+(menu==="settings"?" settings-dialog":"")} aria-label={menu==="settings"?(night?"夜間設定":"部署設定"):menu==="finish"?"部署完成":menu==="gate"?"升級大門":menu==="yard"?"擴建前院":"大門維修"} onCancel={e=>{e.preventDefault();setMenu(null);}}>{menu==="settings"?<><button type="button" className="settings-close" aria-label="關閉設定" onClick={()=>setMenu(null)}>×</button><h2>設定</h2><AudioSettingsButton/><p>第 {run.day} 日</p><p>持有 <Voucher amount={run.money}/></p><button className="action" onClick={onMenu}>返回主選單</button></>:menu==="finish"?<><h2>部署完成</h2><p>確定完成防禦部署？確認後將進入夜晚階段。</p><button type="button" className="action primary" onClick={()=>{setMenu(null);onAdvance?.();}}>確認完成</button></>:onConstruct&&<ConstructionPanel run={run} notice={buildNotice} onConstruct={onConstruct} only={menu}/>}{menu!=="settings"&&<button className="action" onClick={()=>setMenu(null)}>{menu==="finish"?"繼續部署":"關閉"}</button>}</dialog>}
 
 </section>{breachAttack&&<button type="button" className="night-breach-skip action" onClick={onBreachComplete}>略過動畫</button>}</>;
}
