import {defenseStats,type DefenseBoard,type DefenseAction} from './defense';
import {defenseCatalog} from '../data/defense';
import {yardColumns,yardRows} from '../config/construction';

// Graybox tuning, deliberately separate from the equipment catalog.
export const COMBAT_STEP_MS=100;
export const zombieCatalog=[
 {id:'walker',name:'普通殭屍',hp:12,speed:0.62,gateDamage:3},
 {id:'runner',name:'快速殭屍',hp:9,speed:1.05,gateDamage:2},
 {id:'brute',name:'重型殭屍',hp:32,speed:0.4,gateDamage:6},
] as const;
export type ZombieKind=typeof zombieCatalog[number]['id'];
type Spawn={at:number;wave:number;kind:ZombieKind;lane:number};
export type Enemy={id:number;kind:ZombieKind;x:number;y:number;hp:number;slow:number;attackSlow:number;controlUntil:number;nextAttack:number;breachSince:number|null};
export type CombatStats={appeared:Record<string,number>;killed:Record<string,number>;damage:Record<string,number>;controlled:number[];purchases:number;merges:number};
export type CombatEffect={kind:'shot'|'mortar'|'shock'|'gate'|'kill';x:number;y:number;fromX:number;fromY:number;at:number};
export type NightCombat={elapsed:number;cursor:number;wave:number;enemies:Enemy[];cooldown:Record<string,number>;stats:CombatStats;effects:CombatEffect[];outcome:'defended'|'breached'|null};
const emptyStats=():CombatStats=>({appeared:{},killed:{},damage:{},controlled:[],purchases:0,merges:0});
export const createNightCombat=():NightCombat=>({elapsed:0,cursor:0,wave:0,enemies:[],cooldown:{},stats:emptyStats(),effects:[],outcome:null});
const spec=(kind:ZombieKind)=>zombieCatalog.find(z=>z.id===kind)!;
export function waveSchedule(day:number):Spawn[]{
 const extra=Math.min(12,Math.max(0,day-1));
 return [0,1,2].flatMap(w=>Array.from({length:8+w*3+extra},(_,i)=>({at:1500+w*15500+i*650,wave:w+1,kind:(i%7===6?'brute':i%3===2?'runner':'walker') as ZombieKind,lane:(i*5+w*2+day)%yardColumns}))).sort((a,b)=>a.at-b.at);
}
const add=(r:Record<string,number>,key:string,n=1)=>{r[key]=(r[key]??0)+n;};
const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
export function recordCombatAction(state:NightCombat,action:DefenseAction):NightCombat{
 const cooldown={...state.cooldown},stats={...state.stats};
 if(action.kind==='move'){cooldown[action.to]=cooldown[action.from]??state.elapsed;delete cooldown[action.from];}
 if(action.kind==='merge'){cooldown[action.to]=Math.max(cooldown[action.from]??state.elapsed,cooldown[action.to]??state.elapsed);delete cooldown[action.from];stats.merges++;}
 if(action.kind==='sell')delete cooldown[action.slot];
 if(action.kind==='purchase'){stats.purchases+=action.orders.length;for(const order of action.orders)cooldown[order.slot]=state.elapsed;}
 return {...state,cooldown,stats};
}
export function stepNightCombat(previous:NightCombat,board:DefenseBoard,day:number,yardLevel:number,gateHp:number):{combat:NightCombat;gateHp:number}{
 if(previous.outcome)return {combat:previous,gateHp};
 const elapsed=previous.elapsed+COMBAT_STEP_MS,rows=yardRows(yardLevel),schedule=waveSchedule(day);
 const combat:NightCombat={...previous,elapsed,enemies:previous.enemies.map(e=>({...e})),cooldown:{...previous.cooldown},stats:{...previous.stats,appeared:{...previous.stats.appeared},killed:{...previous.stats.killed},damage:{...previous.stats.damage},controlled:[...previous.stats.controlled]},effects:previous.effects.filter(e=>elapsed-e.at<500)};
 const effect=(kind:CombatEffect['kind'],x:number,y:number,fromX=x,fromY=y)=>combat.effects.push({kind,x,y,fromX,fromY,at:elapsed});
 while(combat.cursor<schedule.length&&schedule[combat.cursor]!.at<=elapsed){
  const entry=schedule[combat.cursor]!,z=spec(entry.kind);
  combat.enemies.push({id:combat.cursor,kind:z.id,x:entry.lane+.5,y:rows+2,hp:z.hp,slow:0,attackSlow:0,controlUntil:0,nextAttack:elapsed,breachSince:null});
  combat.cursor++;combat.wave=entry.wave;add(combat.stats.appeared,z.id);
 }
 for(const u of [...board.units].sort((a,b)=>a.slot-b.slot)){
  const stats=defenseStats(u,defenseCatalog);if(!stats||!u.hp||!stats.damage||(combat.cooldown[u.slot]??0)>elapsed)continue;
  const position={x:(u.slot-1)%yardColumns+.5,y:Math.floor((u.slot-1)/yardColumns)+.5};
  const target=combat.enemies.filter(e=>e.hp>0&&(stats.globalRange||distance(e,position)<=stats.range)).sort((a,b)=>a.y-b.y||a.id-b.id)[0];
  if(!target)continue;
  combat.cooldown[u.slot]=elapsed+stats.intervalMs;
  const radius=stats.targetMode==='area'?(stats.blastRadius??1.2):stats.targetMode==='small-area'?.75:0;
  const victims=radius?combat.enemies.filter(e=>e.hp>0&&distance(e,target)<=radius):[target];
  effect(u.type==='mortar-tower'?'mortar':u.type==='shock-tower'?'shock':'shot',target.x,target.y,position.x,position.y);
  for(const e of victims){
   const damage=Math.min(e.hp,stats.damage);e.hp-=damage;add(combat.stats.damage,u.type,damage);
   if(e.hp===0){add(combat.stats.killed,e.kind);effect('kill',e.x,e.y);}
   else if(stats.slowPercent>0){e.slow=stats.slowPercent;e.attackSlow=stats.attackSlowPercent??0;e.controlUntil=elapsed+(stats.controlDurationMs??2000);if(!combat.stats.controlled.includes(e.id))combat.stats.controlled.push(e.id);}
  }
 }
 combat.enemies=combat.enemies.filter(e=>e.hp>0);
 for(const e of combat.enemies){
  const z=spec(e.kind),controlled=e.controlUntil>elapsed;
  const speed=z.speed*(1-(controlled?e.slow:0)/100)*COMBAT_STEP_MS/1000;
  if(gateHp>0&&e.y<=rows+.15){
   if(e.nextAttack<=elapsed){gateHp=Math.max(0,gateHp-z.gateDamage);e.nextAttack=elapsed+Math.ceil(1000/(1-(controlled?e.attackSlow:0)/100));effect('gate',e.x,rows);}
  }else{
   e.y=Math.max(0,gateHp>0?Math.max(rows+.15,e.y-speed):e.y-speed);
   if(e.y===0){e.breachSince??=elapsed;if(elapsed-e.breachSince>=3000)combat.outcome='breached';}
  }
 }
 if(!combat.outcome&&combat.cursor===schedule.length&&!combat.enemies.length)combat.outcome='defended';
 return {combat,gateHp};
}
export function combatTotals(stats:CombatStats){
 const sum=(r:Record<string,number>)=>Object.values(r).reduce((a,b)=>a+b,0);
 const appeared=sum(stats.appeared),killed=sum(stats.killed);
 return {appeared,killed,damage:sum(stats.damage),killRate:appeared?killed/appeared:null};
}
