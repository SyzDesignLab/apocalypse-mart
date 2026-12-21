import {enhancedBattle as b} from '../config/combatEnhancements';
import type {DefenseAction,DefenseStats} from './defense';
import type {Enemy} from './nightCombat';

type Timed={value:number;until:number};
type Burn={amount:number;next:number;ticks:number;source:number;type:'prototype-turret'|'mortar-tower'};
type Shock=Timed&{source:number};
export type EnemyStatuses={slow?:Timed;strong?:Timed;recoverUntil?:number;suppress?:Timed;burn?:Burn;shock?:Shock};
type Focus={target:number;streak:number};
export type EnhancementCombatState={balance?:20;serial:number;slots:Record<string,number>;focus:Record<string,Focus>;statuses:Record<string,EnemyStatuses>};
export const emptyEnhancementCombat=():EnhancementCombatState=>({serial:0,slots:{},focus:{},statuses:{}});
export const cloneEnhancementCombat=(s:EnhancementCombatState):EnhancementCombatState=>({...s,slots:{...s.slots},focus:{...s.focus},statuses:Object.fromEntries(Object.entries(s.statuses).map(([id,t])=>[id,{...t}]))});
export function recordEnhancementAction(s:EnhancementCombatState,a:DefenseAction):EnhancementCombatState{
 if(a.kind==='enhance')return s;
 const next={...s,slots:{...s.slots},focus:{...s.focus}};
 const remove=(slot:number)=>{const origin=next.slots[slot];if(origin!==undefined)delete next.focus[origin];delete next.slots[slot];};
 if(a.kind==='sell')remove(a.slot);
 if(a.kind==='merge')remove(a.from);
 if(a.kind==='move'){
  const origin=next.slots[a.from];delete next.slots[a.from];
  if(origin!==undefined)next.slots[a.to]=origin;
 }
 return next;
}
export const towerSource=(s:EnhancementCombatState,slot:number)=>s.slots[slot]??(s.slots[slot]=++s.serial);
export function focusBonus(s:EnhancementCombatState,source:number,target:number,max:number){
 if(!max){delete s.focus[source];return 0;}
 const last=s.focus[source],streak=last?.target===target?Math.min(3,last.streak+1):0;
 s.focus[source]={target,streak};
 return Math.min(max,streak*b.machine.focusStep);
}
export function chance(source:number,enemy:number,elapsed:number,salt:number){
 let x=Math.imul(source+1,0x9e3779b1)^Math.imul(enemy+1,0x85ebca6b)^Math.imul(elapsed/100+1,0xc2b2ae35)^salt;
 x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
export function directDamage(stats:DefenseStats,enemy:Pick<Enemy,'kind'|'hp'>,maxHp:number,resistance:number,critical:boolean,scale:number,focus:number,amp:number){
 const s=stats.special??{};
 const bonus=Math.min(b.damageBonusCap,(s.damage??0)+(enemy.kind==='giant'?s.giant??0:0)+(enemy.hp<maxHp*b.common.executeHp?s.execute??0:0)+focus);
 const pierce=Math.min(b.penetrationCap,1-(1-(stats.armorPierce??0))*(1-(s.penetration??0)));
 return stats.damage*scale*(1+bonus)*(critical?Math.min(b.critMultiplierCap,b.common.critMultiplier):1)*(1-Math.max(0,resistance*(1-pierce)))*(1+Math.min(b.shockAmplifyCap,amp));
}
const distance=(a:{x:number;y:number},c:{x:number;y:number})=>Math.hypot(a.x-c.x,a.y-c.y);
function nearest(enemies:readonly Enemy[],center:Enemy){return [...enemies].sort((a,c)=>distance(a,center)-distance(c,center)||a.id-c.id);}
type Derived={enemy:Enemy;scale:number};
export function derivedHits(type:string,stats:DefenseStats,sourcePos:{x:number;y:number},target:Enemy,primary:readonly Enemy[],candidates:readonly Enemy[],echo:boolean):Derived[]{
 const s=stats.special??{},seen=new Set(primary.map(e=>e.id)),out:Derived[]=[];
 const available=()=>candidates.filter(e=>e.hp>0&&!seen.has(e.id));
 const add=(e:Enemy|undefined,scale:number)=>{if(e&&out.length<b.secondaryLimit){out.push({enemy:e,scale});seen.add(e.id);}};
 if(type==='prototype-turret'){
  if(s.pierce){
   const dx=target.x-sourcePos.x,dy=target.y-sourcePos.y,length=Math.hypot(dx,dy);
   const extension=(e:Enemy)=>(e.x-target.x)*dx+(e.y-target.y)*dy;
   if(length>0)available().filter(e=>extension(e)>0&&Math.abs((e.x-target.x)*dy-(e.y-target.y)*dx)/length<=.5)
    .sort((a,c)=>extension(a)-extension(c)||a.id-c.id).slice(0,s.pierce).forEach((e,i)=>add(e,b.machine.pierceDecay**(i+1)));
  }
  if(s.split)add(nearest(available(),target)[0],s.split);
 }
 if(type==='mortar-tower'&&s.echo&&echo){
  const radius=stats.blastRadius??1.2;
  const center=nearest(available().filter(e=>distance(e,target)<=2*radius&&distance(e,sourcePos)<=stats.range),target)[0];
  if(center)nearest(available().filter(e=>distance(e,center)<=radius),center).forEach(e=>add(e,b.mortar.echoDamage));
 }
 if(type==='shock-tower'&&s.chain){
  let from=target;
  for(let i=0;i<s.chain&&out.length<b.secondaryLimit;i++){
   const next=nearest(available().filter(e=>distance(e,from)<=stats.range),from)[0];
   if(!next)break;
   add(next,b.shock.chainDecay**(i+1));from=next;
  }
 }
 return out;
}
function stronger(prior:Timed|undefined,value:number,until:number,now:number){
 return !prior||prior.until<=now||value>=prior.value?{value,until}:prior;
}
export function applyControl(status:EnemyStatuses,stats:DefenseStats,scale:number,now:number){
 const slow=Math.min(b.slowCap,stats.slowPercent*scale),duration=stats.controlDurationMs??2000;
 if(slow>0){
  status.slow=stronger(status.slow,Math.min(slow,b.slowBaseCap),now+duration,now);
  if(slow>b.slowBaseCap){
   const previous=status.strong;
   if(previous&&previous.until>now){if(slow>previous.value)status.strong={...previous,value:slow};}
   else if(now>=(status.recoverUntil??0)){
    const until=now+Math.min(duration,b.strongMs);
    status.strong={value:slow,until};status.recoverUntil=until+b.strongRecoveryMs;
   }
  }
 }
 const suppression=Math.min(b.attackSlowCap,(stats.attackSlowPercent??0)*scale);
 if(suppression>0)status.suppress=stronger(status.suppress,suppression,now+duration,now);
}
export function applyAttackStatus(status:EnemyStatuses,stats:DefenseStats,type:string,source:number,scale:number,now:number){
 applyControl(status,stats,scale,now);
 const s=stats.special??{};
 if(s.shock&&(!status.shock||status.shock.until<=now||s.shock>=status.shock.value)){
  status.shock={value:Math.min(b.shockAmplifyCap,s.shock),source,until:now+(stats.controlDurationMs??2000)};
 }
 if(s.burn&&(type==='prototype-turret'||type==='mortar-tower')){
  const amount=(stats.levelDps??0)*b.burnDps*b.burnTickMs/1000;
  const prior=status.burn;
  // A rapid same-strength refresh extends duration, but cannot postpone the next tick.
  if(amount>0&&(!prior||amount>=prior.amount))status.burn={amount,source,type,next:prior?.next??now+b.burnTickMs,ticks:b.burnMs/b.burnTickMs};
 }
}
export function advanceBurn(status:EnemyStatuses,now:number){
 const burn=status.burn;
 if(!burn||burn.next>now)return;
 if(burn.ticks>1)status.burn={...burn,next:burn.next+b.burnTickMs,ticks:burn.ticks-1};
 else delete status.burn;
 return burn;
}
export const shockAmplify=(status:EnemyStatuses|undefined,source:number,now:number)=>{
 const shock=status?.shock;return shock&&shock.until>now&&shock.source!==source?shock.value:0;
};
export function updateEnemyControl(enemy:Enemy,status:EnemyStatuses|undefined,now:number){
 if(!status)return;
 if(status.slow&&status.slow.until<=now)delete status.slow;
 if(status.strong&&status.strong.until<=now)delete status.strong;
 if(status.recoverUntil!==undefined&&status.recoverUntil<=now)delete status.recoverUntil;
 if(status.suppress&&status.suppress.until<=now)delete status.suppress;
 if(status.shock&&status.shock.until<=now)delete status.shock;
 enemy.slow=Math.max(status.slow?.value??0,status.strong?.value??0);
 enemy.attackSlow=status.suppress?.value??0;
 enemy.controlUntil=Math.max(status.slow?.until??0,status.strong?.until??0,status.suppress?.until??0);
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const real=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const int=(v:unknown,min:number,max:number):v is number=>real(v,min,max)&&Number.isSafeInteger(v);
const keyNum=(k:string)=>String(Number(k))===k?Number(k):NaN;
export function validEnhancementCombat(v:unknown,slots:number,elapsed:number,cursor:number,enemies:ReadonlySet<number>):v is EnhancementCombatState{
 if(!record(v)||v.balance!==undefined&&v.balance!==20||!int(v.serial,0,Number.MAX_SAFE_INTEGER)||!record(v.slots)||!record(v.statuses)||!record(v.focus))return false;
 const serial=v.serial;
 if(!Object.entries(v.slots).every(([k,n])=>int(keyNum(k),1,slots)&&int(n,1,serial))||new Set(Object.values(v.slots)).size!==Object.keys(v.slots).length)return false;
 const active=new Set(Object.values(v.slots));
 if(!Object.entries(v.focus).every(([k,f])=>active.has(keyNum(k))&&record(f)&&int(f.target,0,cursor-1)&&int(f.streak,0,3)))return false;
 const clock=(n:unknown,max=5000)=>int(n,elapsed+1,elapsed+max);
 const timed=(s:unknown,max:number,min=Number.MIN_VALUE)=>record(s)&&real(s.value,min,max)&&clock(s.until);
 return Object.entries(v.statuses).every(([k,t])=>{
  if(!enemies.has(keyNum(k))||!record(t)||!Object.keys(t).length||Object.keys(t).some(s=>!['slow','strong','recoverUntil','suppress','burn','shock'].includes(s)))return false;
  const {slow,strong,recoverUntil,suppress,burn,shock}=t;
  return (slow===undefined||timed(slow,b.slowBaseCap))&&
   (strong===undefined||timed(strong,b.slowCap,b.slowBaseCap+Number.EPSILON)&&record(strong)&&real(strong.value,b.slowBaseCap,b.slowCap)&&strong.value>b.slowBaseCap&&recoverUntil===Number(strong.until)+b.strongRecoveryMs)&&
   (recoverUntil===undefined||clock(recoverUntil,b.strongMs+b.strongRecoveryMs))&&
   (suppress===undefined||timed(suppress,b.attackSlowCap))&&
   (shock===undefined||timed(shock,b.shockAmplifyCap)&&record(shock)&&int(shock.source,1,serial))&&
   (burn===undefined||record(burn)&&real(burn.amount,Number.MIN_VALUE,1e6)&&clock(burn.next,b.burnTickMs)&&int(burn.ticks,1,b.burnMs/b.burnTickMs)&&int(burn.source,1,serial)&&(burn.type==='prototype-turret'||burn.type==='mortar-tower'));
 });
}
