import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {Run,Phase} from '../../../domain/session';
import {PHASES} from '../../../domain/session';
import {presets,type DevAction,type DevPlan,devMaxLevel} from '../../../domain/devToolbox';
import {constructionOf} from '../../../domain/construction';
import {constructionConfig,gateMax,yardSlots} from '../../../config/construction';
import {defenseSpec,deploymentCatalog} from '../../../data/defense';
import {enhancementIds} from '../../../domain/defense';
import {inventoryCapacity,capacity,maxShelfSlots} from '../../../domain/inventory';
import {products} from '../../../data/products';
import {bagsOf,paperBagId} from '../../../domain/bags';
import {debtStreak} from '../../../domain/economy';
import {defaultTuning,tuningLimits,zombieCatalog,type ZombieKind,type CombatTuning} from '../../../domain/nightCombat';
import {type DevSwitch,type TestSpeed} from '../../../domain/devSettings';
import {currentOrder,ratings} from '../../../domain/checkout';
import './devToolbox.css';
const tabs=['基本','防禦','建設','經營','倍率','逆境','復原'] as const;
const phaseNames:Record<Phase,string>={morning:'清晨',day:'白天',dusk:'黃昏',night:'夜晚',midnight:'深夜'};
const factorNames:Record<keyof CombatTuning,string>={towerDamage:'設備傷害',enemyHp:'敵人血量',enemySpeed:'敵人速度',enemyDamage:'敵人傷害',enemyCount:'敵人數量'};
type Props={run:Run;close:()=>void;preview:(a:DevAction)=>DevPlan;apply:(a:DevAction)=>boolean;restore:(which:'initial'|'previous')=>boolean;canUndo:boolean;exit:()=>void;error:string};
function NumberControl({label,value,min,max,step=1,submit,steps,children}:{label:string;value:number;min:number;max:number;step?:number;submit:(n:number)=>void;steps?:number[];children?:ReactNode}){
 const [input,setInput]=useState(String(value));useEffect(()=>setInput(String(value)),[value]);
 const clamp=(n:number)=>Math.max(min,Math.min(max,Number(n.toFixed(4))));
 return <section className="dev-field"><label><strong>{label}</strong><output>{value.toLocaleString()}</output></label>
 <div className="dev-numeric"><button aria-label={label+' 減少'} disabled={value<=min} onClick={()=>submit(clamp(value-step))}>−</button>
 <input aria-label={label+' 指定數值'} type="number" min={min} max={max} step={step} value={input} onChange={e=>setInput(e.target.value)}/>
 <button aria-label={label+' 增加'} disabled={value>=max} onClick={()=>submit(clamp(value+step))}>＋</button>
 <button disabled={input.trim()===''||!Number.isFinite(Number(input))} onClick={()=>submit(Number(input))}>設定</button></div>
 {steps&&<div className="dev-buttons">{steps.flatMap(n=>[-n,n]).map(n=><button key={n} onClick={()=>submit(clamp(value+n))}>{n>0?'+':''}{n.toLocaleString()}</button>)}</div>}{children}</section>;
}
export function DevToolbox({run,close,preview,apply,restore,canUndo,exit,error}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState<typeof tabs[number]>('基本');
 const [slot,setSlot]=useState(0),[product,setProduct]=useState(products[0]!.id),[create,setCreate]=useState<string>(deploymentCatalog[0].type),[customer,setCustomer]=useState(run.trading.index);
 const [spawnType,setSpawnType]=useState<ZombieKind>('walker'),[spawnCount,setSpawnCount]=useState(1);
 const [pending,setPending]=useState<{action:DevAction;changes:string[]}|{restore:'initial'|'previous';changes:string[]}|null>(null),[reason,setReason]=useState('');
 useEffect(()=>{const dialog=ref.current;if(dialog&&!dialog.open)dialog.showModal();return()=>{if(dialog?.open)dialog.close();};},[]);
 const units=run.defense?.units??[],unit=units.find(u=>u.slot===slot)??units[0],spec=unit&&defenseSpec(unit.type),b=constructionOf(run);
 const orderIndex=Math.max(run.trading.index,Math.min(customer,run.trading.orderIds.length-1));
 const order=currentOrder({...run.trading,index:orderIndex});
 function propose(action:DevAction){const p=preview(action);setReason(p.ok?'':p.reason);if(p.ok)setPending({action,changes:p.changes});}
 function confirm(){if(!pending)return;const ok='action' in pending?apply(pending.action):restore(pending.restore);if(ok){setPending(null);setReason('測試操作已儲存');}else setReason('未寫入，請確認錯誤訊息');}
 const toggle=(key:DevSwitch,label:string)=><label className="dev-switch"><input type="checkbox" checked={!!run.devSettings?.[key]} onChange={e=>propose({kind:'switch',key,enabled:e.target.checked})}/>{label}</label>;
 const direct=(kind:'cash'|'day'|'debtDays'|'yard'|'gateLevel'|'gateHp'|'shelf'|'customers'|'seed')=>(value:number)=>propose({kind,value});
 const stock=product===paperBagId?bagsOf(run).quantity:run.inventory.items.find(i=>i.productId===product)?.quantity??0;
 return <dialog className="dev-toolbox" ref={ref} onCancel={e=>{e.preventDefault();if(pending)setPending(null);else close();}} aria-label="DEV TOOLBOX">
  <header className="dev-head"><div><strong>DEV TOOLBOX</strong><small>獨立測試存檔 · DAY {run.day} · {phaseNames[run.phase]}</small></div><button aria-label="關閉工具箱" onClick={close}>✕</button></header>
  <div className="dev-tabs" role="tablist" aria-label="工具分類">{tabs.map(t=><button role="tab" aria-selected={t===tab} key={t} onClick={()=>{setTab(t);setPending(null);setReason('');}}>{t}</button>)}</div>
  <div className="dev-content">
   {reason&&<p role="status" className="dev-status">{reason}</p>}{error&&<p role="alert" className="dev-status">{error}</p>}
   {tab==='基本'&&<>
    <NumberControl label="物資券" value={run.money} min={-1000000000} max={1000000000} step={1000} steps={[1000,10000,100000]} submit={direct('cash')}><button onClick={()=>propose({kind:'cash',value:0})}>資金歸零</button></NumberControl>
    <NumberControl label="經營天數" value={run.day} min={1} max={365} submit={direct('day')}/>
    <NumberControl label="連續負債天數" value={debtStreak(run.economy.history)} min={0} max={6} submit={direct('debtDays')}><button onClick={()=>propose({kind:'debtDays',value:0})}>負債天數歸零</button><small>第七日由正式結算觸發破產。</small></NumberControl>
    <section className="dev-field"><strong>切換時段（重建當日）</strong><div className="dev-buttons">{PHASES.map(p=><button key={p} onClick={()=>propose({kind:'phase',value:p})}>{phaseNames[p]}</button>)}</div></section>
    <section className="dev-field"><strong>測試快捷</strong>{toggle('freePurchase','免費購買、建設與維修')}{toggle('skipAnimation','快速略過非互動轉場動畫')}<small>免費模式仍記錄正常交易價格，等額資金補助另列為測試調整。</small><label>夜間速度<select aria-label="測試戰鬥速度" value={run.devSettings?.speed??1} onChange={e=>propose({kind:'speed',value:Number(e.target.value) as TestSpeed})}>{[1,2,5,10].map(n=><option key={n} value={n}>{n}×</option>)}</select></label></section>
    <NumberControl label="固定隨機種子" value={run.seed} min={0} max={4294967295} submit={direct('seed')}/>
   </>}
   {tab==='防禦'&&<>
    <section className="dev-field"><strong>免費新增設備</strong><select aria-label="新增設備種類" value={create} onChange={e=>setCreate(e.target.value)}>{deploymentCatalog.map(s=><option key={s.type} value={s.type}>{s.name}</option>)}</select><button onClick={()=>propose({kind:'createUnit',type:create})}>新增至空格</button></section>
    <section className="dev-field"><label>指定設備<select aria-label="指定設備" value={unit?.slot??0} onChange={e=>setSlot(Number(e.target.value))}>{!units.length&&<option value={0}>沒有設備</option>}{units.map(u=><option key={u.slot} value={u.slot}>格 {u.slot} · {defenseSpec(u.type)?.name} Lv.{u.level}</option>)}</select></label></section>
    {unit&&spec&&<>
     <NumberControl key={'level'+unit.slot} label="設備等級" value={unit.level} min={1} max={devMaxLevel} submit={value=>propose({kind:'unitLevel',slot:unit.slot,value})}/>
     <NumberControl key={'hp'+unit.slot} label="設備耐久" value={unit.hp} min={0} max={spec.maxHp[unit.level-1]!} step={10} submit={value=>propose({kind:'unitHp',slot:unit.slot,value})}><div className="dev-buttons"><button onClick={()=>propose({kind:'unitHp',slot:unit.slot,value:spec.maxHp[unit.level-1]!})}>完全修復</button><button onClick={()=>propose({kind:'unitHp',slot:unit.slot,value:0})}>摧毀設備</button></div></NumberControl>
     <section className="dev-field"><strong>特殊強化</strong><small>目前：{enhancementIds(unit).join('、')||'無'}；手動指定會覆蓋強化與待選（僅測試存檔）。</small><select aria-label="特殊強化" value={unit.enhancement??''} onChange={e=>propose({kind:'enhancement',slot:unit.slot,value:e.target.value})}><option value="">無／移除強化</option>{spec.enhancements.map(e=><option disabled={unit.level<5} key={e.id} value={e.id}>{e.name}</option>)}</select><button onClick={()=>propose({kind:'removeUnit',slot:unit.slot})}>測試移除指定設備</button></section>
    </>}
    <div className="dev-buttons"><button onClick={()=>propose({kind:'allLv1'})}>全部設備 Lv.1</button><button onClick={()=>propose({kind:'clearDefense'})}>清除全部設備</button></div>
    <section className="dev-field"><strong>夜間戰鬥</strong><label>指定生成喪屍<select aria-label="指定喪屍種類" value={spawnType} onChange={e=>setSpawnType(e.target.value as ZombieKind)}>{zombieCatalog.map(z=><option value={z.id} key={z.id}>{z.name}</option>)}</select></label><label>生成數量<input aria-label="生成數量" type="number" min={1} max={20} value={spawnCount} onChange={e=>setSpawnCount(Number(e.target.value))}/></label><div className="dev-buttons"><button onClick={()=>propose({kind:'spawn',type:spawnType,count:spawnCount})}>生成指定喪屍</button><button onClick={()=>propose({kind:'clearEnemies'})}>清除場上敵人</button></div>{toggle('gateImmune','大門無敵')}{toggle('freezeSpawn','暫停生成')}{toggle('freezeMovement','暫停敵人移動及攻門')}{toggle('hideHealth','隱藏敵人血條')}{toggle('showDamage','顯示實際累計傷害')}{toggle('showCollision','顯示進場判定輪廓')}{toggle('showRange','顯示所有設備射程')}<div className="dev-buttons"><button onClick={()=>propose({kind:'restartBattle'})}>重啟本晚</button><button onClick={()=>propose({kind:'victory'})}>模擬成功</button><button onClick={()=>propose({kind:'breach'})}>模擬攻陷</button></div></section>
   </>}
   {tab==='建設'&&<>
    <NumberControl label="前院等級" value={b.yardLevel} min={1} max={constructionConfig.yardMaxLevel} submit={direct('yard')}><small>{yardSlots(b.yardLevel)} 格；縮減會預覽移動或移除。</small></NumberControl>
    <NumberControl label="大門等級" value={b.gateLevel} min={1} max={constructionConfig.maxLevel} submit={direct('gateLevel')}/>
    <NumberControl label="大門耐久" value={b.gateHp} min={0} max={gateMax(b.gateLevel)} step={10} submit={direct('gateHp')}><div className="dev-buttons"><button onClick={()=>propose({kind:'gateHp',value:gateMax(b.gateLevel)})}>大門完全修復</button><button onClick={()=>propose({kind:'gateHp',value:0})}>破壞大門</button></div><small>破壞大門 ≠ 商店攻陷。</small></NumberControl>
    <NumberControl label="貨架容量" value={inventoryCapacity(run.inventory)} min={capacity(1)} max={maxShelfSlots} submit={direct('shelf')}/>
   </>}
   {tab==='經營'&&<>
    <section className="dev-field"><label>選擇商品<select aria-label="指定商品" value={product} onChange={e=>setProduct(e.target.value)}>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value={paperBagId}>紙袋</option></select></label></section>
    <NumberControl key={product} label="指定商品庫存" value={stock} min={0} max={100000} step={10} submit={value=>propose({kind:'stock',id:product,value})}><div className="dev-buttons"><button onClick={()=>propose({kind:'stock',id:product,value:0})}>清空指定商品</button><button onClick={()=>propose({kind:'clearStock'})}>清空商品及紙袋</button></div></NumberControl>
    <section className="dev-field"><strong>加工設備：{run.processing?'已擁有熱水機':'未擁有熱水機'}</strong><div className="dev-buttons"><button disabled={!!run.processing} onClick={()=>propose({kind:'processing',enabled:true})}>解鎖熱水機</button><button disabled={!run.processing} onClick={()=>propose({kind:'processing',enabled:false})}>移除熱水機</button></div><small>僅在首筆交易前修改；次日出現加工訂單。</small></section>
    <NumberControl label="顧客總數" value={run.trading.orderIds.length} min={run.trading.index} max={100} submit={direct('customers')}/>
    {!run.trading.closed&&order&&<>
     <section className="dev-field"><label>指定顧客<select aria-label="指定顧客" value={orderIndex} onChange={e=>setCustomer(Number(e.target.value))}>{run.trading.orderIds.slice(run.trading.index).map((id,i)=><option key={i} value={run.trading.index+i}>第 {run.trading.index+i+1} 位 · {id}</option>)}</select></label></section>
     <NumberControl key={orderIndex} label="顧客預算" value={order.budget} min={0} max={100000} step={10} submit={value=>propose({kind:'budget',index:orderIndex,value})}/>
     <section className="dev-field"><label>指定滿意度<select aria-label="指定滿意度" value={run.trading.test?.ratings?.[orderIndex]??'auto'} onChange={e=>propose({kind:'rating',index:orderIndex,value:e.target.value as typeof ratings[number]|'auto'})}><option value="auto">正常判定</option>{ratings.map(r=><option key={r}>{r}</option>)}</select></label><label>交易反應<select aria-label="交易反應" value={run.trading.test?.reactions?.[orderIndex]??'auto'} onChange={e=>propose({kind:'reaction',index:orderIndex,value:e.target.value as 'auto'|'accept'|'reject'})}><option value="auto">正常判定</option><option value="accept">接受合法協商</option><option value="reject">拒絕交易／協商</option></select></label><small>強制滿意度用於回饋，成交與小費仍依實際規則。</small></section>
    </>}
   </>}
   {tab==='倍率'&&<>{(Object.keys(factorNames) as (keyof CombatTuning)[]).map(key=><NumberControl key={key} label={factorNames[key]+'倍率'} value={(run.devCombat??defaultTuning)[key]} min={tuningLimits[key][0]} max={tuningLimits[key][1]} step={.1} submit={value=>propose({kind:'factor',key,value})}/>)}<button onClick={()=>propose({kind:'resetRules'})}>重設測試倍率及開關</button><small>改倍率時，若在戰鬥中將重啟本晚並保留現有大門耐久。</small></>}
   {tab==='逆境'&&<div className="dev-preset-list">{presets.map(([id,name])=><button key={id} onClick={()=>propose({kind:'preset',id})}>{name}<span>預覽</span></button>)}</div>}
   {tab==='復原'&&<><p>所有工具操作前自動保留快照；正式存檔不受影響。</p><button disabled={!canUndo} onClick={()=>setPending({restore:'previous',changes:['還原上一次工具操作前的完整測試存檔（包含後續戰鬥及交易進度）']})}>復原上一次操作</button><button onClick={()=>setPending({restore:'initial',changes:['還原本次測試開始前狀態；所有後續測試進度還原']})}>還原本次測試開始前狀態</button><button onClick={()=>propose({kind:'resetRules'})}>重設所有測試倍率及開關</button><button onClick={exit}>返回正式主選單</button></>}
  </div>
  {pending&&<section className="dev-confirm" role="group" aria-label="操作預覽"><strong>確認測試操作</strong><ul>{pending.changes.map((c,i)=><li key={i}>{c}</li>)}</ul><small>套用前保留復原快照；不修改正式存檔。</small><div className="dev-buttons"><button onClick={()=>setPending(null)}>取消</button><button className="dev-apply" onClick={confirm}>確認套用</button></div></section>}
 </dialog>;
}
