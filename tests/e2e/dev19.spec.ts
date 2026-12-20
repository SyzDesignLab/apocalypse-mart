import {test,expect,type Page} from '@playwright/test';
import {enhancedBattle as rules} from '../../src/config/combatEnhancements';
import {combat16DefenseCatalog,defenseCatalog} from '../../src/data/defense';
import {defenseStats,defenseTransaction,eligibleDefenseEnhancements,type DefenseBoard,type DefenseUnit,type DefenseContext} from '../../src/domain/defense';
import {applyAttackStatus,applyControl,advanceBurn,emptyEnhancementCombat,focusBonus,chance,directDamage,derivedHits,shockAmplify,recordEnhancementAction,towerSource,updateEnemyControl,type EnemyStatuses} from '../../src/domain/enhancedCombat';
import {createNightCombat,stepNightCombat,waveSchedule,validNightCombat,zombieSpec,recordCombatAction,type Enemy,type NightCombat} from '../../src/domain/nightCombat';
import {restoreNewEnhancementOptions,tickDefense} from '../../src/domain/defenseSession';
import {advanceRun,newGame,type Run} from '../../src/domain/session';
import {readGameSave} from '../../src/services/storage/gameSave';

const key='apocalypse-mart:save';
const mg='prototype-turret', mortar='mortar-tower', shock='shock-tower';
const categories=[2,4,7,10];
const unit=(type:string,level=2,slot=7,...ids:string[]):DefenseUnit=>({slot,type,level,hp:defenseCatalog.find(s=>s.type===type)!.maxHp[level-1]!,paidCost:100,...(ids.length?{specials:ids.map((id,i)=>({id,level:categories[i]!}))}:{})});
const stats=(type:string,level:number,...ids:string[])=>defenseStats(unit(type,level,7,...ids),defenseCatalog)!;
const enemy=(id:number,x:number,y:number,hp=100,kind:Enemy['kind']='walker'):Enemy=>({id,kind,x,y,hp,slow:0,attackSlow:0,controlUntil:0,nextAttack:1000000,breachSince:null});
const board=(...units:DefenseUnit[]):DefenseBoard=>({units,purchased:0,sold:0});
const dusk=(...units:DefenseUnit[]):Run=>{
 const game=newGame(undefined,42);
 return {...game.run,phase:'dusk',money:1000,trading:{...game.run.trading,closed:true},defense:board(...units)};
};
function read(run:Run){
 const raw=JSON.stringify({...newGame(undefined,42),run});
 const w=globalThis as typeof globalThis&{window?:Window},prior=Object.getOwnPropertyDescriptor(w,'window');
 try {Object.defineProperty(w,'window',{value:{localStorage:{getItem:()=>raw}},configurable:true});return readGameSave();}
 finally {if(prior)Object.defineProperty(w,'window',prior);else Reflect.deleteProperty(w,'window');}
}
const scene=(...enemies:Enemy[]):NightCombat=>({...createNightCombat(),cursor:waveSchedule(7).length,enemies});
const step=(c:NightCombat,...units:DefenseUnit[])=>stepNightCombat(c,board(...units),7,1,100).combat;
test('DEV-19 ordinary damage, giant, execution threshold, critical and anti-resistance follow one order',()=>{
 const s=stats(mg,7,'power-percent','giant-slayer','execute','resistance-pierce');
 const g=enemy(0,0,0,19,'giant');
 const factor=1-.15*(1-(1-(1-.09)*(1-.50)));
 expect(directDamage(s,g,100,.15,true,1,0,.1)).toBeCloseTo(s.damage*1.9*1.5*factor*1.1);
 expect(directDamage(s,{...g,hp:20},100,.15,false,1,0,0)).toBeCloseTo(s.damage*1.5*factor);
 expect(directDamage({...s,special:{...s.special,damage:10},armorPierce:.9},g,100,.15,true,1,.3,.3)).toBeCloseTo(s.damage*2*1.5*.97*1.1);
 const outcomes=Array.from({length:4096},(_,i)=>chance(1,2,i*100,19));
 expect(outcomes.filter(x=>x<rules.common.crit).length/4096).toBeCloseTo(.2,1);
 expect(outcomes[70]).toBe(chance(1,2,7000,19));expect(outcomes[70]).not.toBe(chance(1,2,7000,29));
 expect(stats(mg,4,'critical').special?.critical).toBe(.2);
});
test('DEV-19 frequency, radius, blast and electric upgrades retain existing limits',()=>{
 const base=stats(mg,7),faster=stats(mg,7,'quick-cycle','machine-feed');
 expect(faster.intervalMs).toBeCloseTo(base.intervalMs/1.45);
 expect(stats(mg,20,'quick-cycle','machine-feed').intervalMs).toBe(100);
 const max:DefenseUnit={...unit(mg,20),specials:[{id:'machine-burn',level:2}],pendingSpecial:{level:20,options:['quick-cycle','machine-feed']}};
 expect(eligibleDefenseEnhancements(max,defenseCatalog)).toEqual([]);
 const m=stats(mortar,7,'mortar-radius','mortar-power','range');
 expect(m.blastRadius).toBeCloseTo(stats(mortar,7).blastRadius!*1.15);
 expect(m.range).toBe(stats(mortar,7).range+1);
 expect(directDamage(m,enemy(0,0,0),100,0,false,1,0,0)).toBeCloseTo(m.damage*1.25);
 const s=stats(shock,10,'shock-power','shock-slow','shock-suppress','shock-duration');
 expect(directDamage(s,enemy(0,0,0),100,0,false,1,0,0)).toBeCloseTo(s.damage*1.25);
 expect(s.slowPercent).toBe(44);expect(s.attackSlowPercent).toBe(30);
 expect(s.controlDurationMs).toBe(Math.round(stats(shock,10).controlDurationMs!*1.25));
});
test('DEV-19 consecutive machine fire is capped and resets when the primary changes',()=>{
 const s=emptyEnhancementCombat(),a=towerSource(s,1);
 expect([0,1,2,3,4].map(()=>focusBonus(s,a,7,.3))).toEqual([0,.1,.2,.3,.3]);
 expect(focusBonus(s,a,8,.3)).toBe(0);
 const moved=recordEnhancementAction(s,{kind:'move',from:1,to:2});
 expect(towerSource(moved,2)).toBe(a);
 const merged=recordEnhancementAction(moved,{kind:'merge',from:2,to:3});
 expect(towerSource(merged,2)).not.toBe(a);
});
test('DEV-19 piercing, splitting, arcing and echoes use at most two distinct extra living targets',()=>{
 const main=enemy(0,1,1),a=enemy(1,2,2),b=enemy(2,3,3),c=enemy(3,1.5,.7),dead=enemy(4,1.5,1.5,0),base=[main,b,c,dead,a];
 const gun=stats(mg,4,'machine-pierce','machine-split');
 expect(derivedHits(mg,gun,{x:0,y:0},main,[main],base,false).map(h=>[h.enemy.id,h.scale])).toEqual([[1,.5],[2,.25]]);
 expect(derivedHits(mg,stats(mg,2,'machine-split'),{x:0,y:0},main,[main],base,false).map(h=>[h.enemy.id,h.scale])).toEqual([[3,.3]]);
 expect(derivedHits(shock,stats(shock,2,'shock-chain'),{x:0,y:0},main,[main,c],base,false).map(h=>[h.enemy.id,h.scale])).toEqual([[1,.6],[2,.36]]);
 const bomb=stats(mortar,4,'mortar-echo','range'),pos={x:1,y:1};
 expect(derivedHits(mortar,bomb,pos,main,[main,c],base,false)).toEqual([]);
 expect(derivedHits(mortar,bomb,pos,main,[main,c],base,true).map(h=>[h.enemy.id,h.scale])).toEqual([[1,.5]]);
 expect(bomb.special?.echo).toBe(.2);
});
test('DEV-19 derived hits do not attach statuses and partially entered targets are protected',()=>{
 const main=enemy(0,.5,2.1),second=enemy(1,.5,2.6),third=enemy(2,.5,3.4),off=enemy(3,.5,3.8);
 const gun=unit(mg,4,7,'machine-pierce','machine-burn');
 const c=step(scene(main,second,third,off),gun);
 expect(c.enhancements?.statuses[0]?.burn?.source).toBe(1);
 expect(c.enhancements?.statuses[1]).toBeUndefined();expect(c.enhancements?.statuses[2]).toBeUndefined();
 expect(c.enemies.find(e=>e.id===3)?.hp).toBe(100);
 expect(c.effects.filter(e=>e.kind==='damage')).toHaveLength(3);
 const d=step(scene(main,second,third,off),unit(shock,4,7,'shock-chain','shock-vulnerable'));
 expect(d.enhancements?.statuses[0]?.shock).toBeDefined();expect(d.enhancements?.statuses[1]?.shock).toBeDefined(); // original small radius
 expect(d.enhancements?.statuses[2]).toBeUndefined();expect(d.enemies.find(e=>e.id===2)?.hp).toBeLessThan(100);
});
test('DEV-19 burn ticks use base DPS, preserve cadence on refresh, and reject weaker sources',()=>{
 const st:EnemyStatuses={},base=stats(mg,4,'machine-burn'),boost=stats(mg,4,'machine-burn','power-percent','machine-feed');
 applyAttackStatus(st,base,mg,11,1,0);
 expect(st.burn?.amount).toBeCloseTo(stats(mg,4).damage/stats(mg,4).intervalMs*50);
 applyAttackStatus(st,boost,mg,12,1,400);
 expect(st.burn).toMatchObject({source:12,next:500,ticks:6});
 applyAttackStatus(st,stats(mg,2,'machine-burn'),mg,21,1,450);
 expect(st.burn).toMatchObject({source:12,next:500,ticks:6});
 expect(advanceBurn(st,499)).toBeUndefined();
 const six=Array.from({length:6},(_,i)=>advanceBurn(st,500*(i+1)));
 expect(six.every(x=>x?.source===12)).toBe(true);expect(st.burn).toBeUndefined();
});
test('DEV-19 burn remains attributed after sale and a real finishing tick counts once',()=>{
 const u=unit(mg,2,7,'machine-burn');
 let c=step(scene(enemy(0,.5,2.1,2.5)),u);
 expect(c.enemies[0]?.hp).toBe(.1);
 c=recordCombatAction(c,{kind:'sell',slot:7});
 for(let i=0;i<6;i++)c=step(c);
 expect(c.enemies).toHaveLength(0);expect(c.stats.killed.walker).toBe(1);
 expect(c.stats.killsByTower?.[mg]).toBe(1);expect(c.stats.damage[mg]).toBe(2.5);
 expect(c.stats.sourceLedger).toEqual({'1':{type:mg,damage:2.5,kills:1}});
 expect(c.enhancements?.statuses[0]).toBeUndefined();
});
test('DEV-19 mortar original splash applies burn, detonation falloff targets do not',()=>{
 const u=unit(mortar,4,7,'mortar-burn','mortar-echo');
 const p=enemy(0,.5,2,1000),s=enemy(1,.8,2.3,1000),target=enemy(2,2.4,2.1,1000);
 const at=Array.from({length:30},(_,i)=>i*100).find(t=>chance(1,0,t+100,29)<.2)!;
 const c=step({...scene(p,s,target),elapsed:at},u);
 expect(c.enhancements?.statuses[0]?.burn?.type).toBe(mortar);
 expect(c.enhancements?.statuses[1]?.burn?.type).toBe(mortar);
 expect(c.enhancements?.statuses[2]).toBeUndefined();expect(c.enemies.find(e=>e.id===2)?.hp).toBeLessThan(1000);
 const burn=c.enhancements!.statuses[0]!.burn!;
 expect(burn.amount).toBeCloseTo(stats(mortar,4).damage/stats(mortar,4).intervalMs*50);
});
test('DEV-19 control strength and suppression do not stack, strong control recovers independently',()=>{
 const st:EnemyStatuses={},target=enemy(0,1,1),max={...stats(shock,20),slowPercent:90,attackSlowPercent:90};
 applyControl(st,max,1,0);applyControl(st,max,1,1500);
 updateEnemyControl(target,st,1900);expect(target.slow).toBe(70);expect(target.attackSlow).toBe(40);
 applyControl(st,max,1,2000);updateEnemyControl(target,st,2000);
 expect(target.slow).toBe(45);expect(st.recoverUntil).toBe(5000);
 applyControl(st,max,1,4999);updateEnemyControl(target,st,4999);expect(target.slow).toBe(45);
 applyControl(st,max,1,5000);updateEnemyControl(target,st,5000);expect(target.slow).toBe(70);
 applyControl(st,stats(shock,2),.75,5100);updateEnemyControl(target,st,5100);expect(target.attackSlow).toBe(40);
 const neutral:EnemyStatuses={};
 applyControl(neutral,stats(shock,4,'shock-slow','shock-duration'),.75,100);
 expect(neutral.strong).toBeUndefined();expect(neutral.slow?.value).toBeCloseTo(28.5);
 expect(neutral.slow?.until).toBe(100+Math.round(2150*1.25));
});
test('DEV-19 shock excludes same source before and after moving; nonsticky slot does not own it',()=>{
 const state=emptyEnhancementCombat(),source=towerSource(state,8),other=towerSource(state,9),status:EnemyStatuses={};
 applyAttackStatus(status,stats(shock,2,'shock-vulnerable'),shock,source,1,100);
 expect(shockAmplify(status,source,100)).toBe(0);expect(shockAmplify(status,other,100)).toBe(.1);
 let next=recordEnhancementAction(state,{kind:'move',from:8,to:10});
 expect(shockAmplify(status,towerSource(next,10),100)).toBe(0);
 next=recordEnhancementAction(next,{kind:'sell',slot:10});
 expect(shockAmplify(status,towerSource(next,10),100)).toBe(.1);
 expect(shockAmplify(status,other,5000)).toBe(0);
 applyAttackStatus(status,stats(shock,2,'shock-vulnerable'),shock,other,1,200);
 expect(status.shock?.source).toBe(other);expect(shockAmplify(status,source,200)).toBe(.1);
});
test('DEV-19 prior empty offers recover once, old nonempty offers, charges and inert range survive',()=>{
 const old={...unit(mg,4,7,'firepower'),enhancement:'range',enhancementLevel:undefined,pendingSpecial:{level:4,options:[]}};
 const offered={...unit(mortar,4,8),specials:[],pendingSpecial:{level:4,options:['firepower']}};
 const initial=dusk(old,offered),run=restoreNewEnhancementOptions(initial);
 const u=run.defense!.units[0]!;
 expect(u.pendingSpecial?.options).toHaveLength(3);expect(u.pendingSpecial?.options).not.toContain('range');
 expect(u.paidCost).toBe(old.paidCost);expect(u.enhancement).toBe('range');
 expect(run.money).toBe(initial.money);expect(run.defense!.units[1]).toBe(offered);
 expect(restoreNewEnhancementOptions(run)).toBe(run);expect(read(run).kind).toBe('valid');
 for(const type of [mg,mortar,shock]){
  let current=unit(type,1,7);
  for(let level=2;level<=20;level++){
   const ctx:DefenseContext={board:board(unit(type,1,8),current),money:100000,yardLevel:1,phase:'dusk',finished:false,paused:false,seed:42};
   const next=defenseTransaction(ctx,{kind:'merge',from:8,to:7},defenseCatalog).state;
   expect(next).not.toBe(ctx);current=next.board.units[0]!;
   if(!current.pendingSpecial)continue;
   expect(current.pendingSpecial.options.length).toBeGreaterThan(0);
   const id=current.pendingSpecial.options[0]!;
   const chose=defenseTransaction(next,{kind:'enhance',slot:7,enhancement:id,...(level>=15?{replace:current.specials![0]!.id}:{})},defenseCatalog).state;
   expect(chose).not.toBe(next);current=chose.board.units[0]!;
  }
  expect(current.level).toBe(20);expect(current.specials).toHaveLength(4);
 }
 expect(defenseStats(old,defenseCatalog)?.range).toBe(defenseStats(old,combat16DefenseCatalog)?.range);
 const night=advanceRun(initial),archived={...night,nightCombat:{...night.nightCombat!,enhancements:undefined}};
 expect(restoreNewEnhancementOptions(archived)).toBe(archived);expect(read(archived).kind).toBe('valid');
});
test('DEV-19 persisted burn, shock, source and step equivalence pass real save validation',()=>{
 const start=advanceRun(dusk(unit(mg,2,7,'machine-burn'),unit(shock,4,8,'shock-vulnerable','shock-slow')));
 let run=start,seen=false;
 for(let i=0;i<450&&run.phase==='night';i++){
  run=tickDefense(run);
  if(run.phase!=='night')break;
  const c=run.nightCombat!,record=c.enhancements?.statuses??{};
  if(Object.values(record).some(t=>t.burn)&&Object.values(record).some(t=>t.shock)){
   seen=true;
   const result=read(run);expect(result.kind).toBe('valid');if(result.kind!=='valid')throw Error('not valid');
   expect(tickDefense(result.save.run,2)).toEqual(tickDefense(tickDefense(run)));
   const bad={...c,enhancements:{...c.enhancements!,statuses:{...record,9999:{shock:{source:1,value:.1,until:c.elapsed+400}}}}};
   expect(validNightCombat(bad,run.day,1)).toBe(false);
  }
 }
 expect(seen).toBe(true);
});
const button=(p:Page,n:string)=>p.getByRole('button',{name:n,exact:true});
const saved=(p:Page)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
async function seed(p:Page,run:Run){
 await p.goto('/');await p.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:key,s:{...newGame(undefined,42),run}});
 await p.reload();
}
test('DEV-19 UI recovers a persisted empty offer once and preserves it after reload',async({page},info)=>{
 const old={...unit(mg,4,7,'firepower'),pendingSpecial:{level:4,options:[]}};
 await seed(page,dusk(old));await button(page,'繼續遊戲').click();
 await page.getByTestId('defense-slot-7').click();await button(page,'選擇特殊強化').click();
 const dialog=page.getByTestId('enhancement-dialog');
 await expect(dialog.getByRole('button',{name:/燃燒彈｜/})).toBeVisible();
 const first=await saved(page),opts=first.run.defense.units[0].pendingSpecial.options;
 expect(opts).toHaveLength(3);expect(opts).toContain('machine-burn');
 if(info.project.name==='preview')await info.attach('DEV-19 燃燒強化候選',{body:await page.screenshot(),contentType:'image/png'});
 await button(page,'稍後選擇').click();await page.reload();await button(page,'繼續遊戲').click();
 expect((await saved(page)).run.defense.units[0].pendingSpecial.options).toEqual(opts);
 await page.getByTestId('defense-slot-7').click();await button(page,'選擇特殊強化').click();
 await dialog.getByRole('button',{name:/燃燒彈｜/}).click();await button(page,'確認特殊強化').click();await expect(dialog).toHaveCount(0);
 expect((await saved(page)).run.defense.units[0].specials).toEqual([{id:'firepower',level:2},{id:'machine-burn',level:4}]);
 expect((await saved(page)).run.money).toBe(first.run.money);
});
test('DEV-19 UI burn and shock from real combat persist across paused reload',async({page},info)=>{
 let run=advanceRun(dusk(unit(mg,2,7,'machine-burn'),unit(shock,2,8,'shock-vulnerable')));
 for(let i=0;i<130;i++){
  run=tickDefense(run);
  const statuses=Object.values(run.nightCombat?.enhancements?.statuses??{});
  if(statuses.some(x=>x.burn)&&statuses.some(x=>x.shock))break;
 }
 expect(run.nightCombat?.enhancements?.statuses).toBeDefined();
 await seed(page,{...run,defensePaused:true});await button(page,'繼續遊戲').click();
 await expect(page.getByTestId('enemy-burning').first()).toBeVisible();
 await expect(page.getByTestId('enemy-shocked').first()).toBeVisible();
 const first=await saved(page);
 if(info.project.name==='preview')await info.attach('DEV-19 燃燒與感電狀態',{body:await page.screenshot(),contentType:'image/png'});
 await page.reload();await button(page,'繼續遊戲').click();await expect(button(page,'繼續夜晚')).toBeVisible();
 await expect(page.getByTestId('enemy-burning').first()).toBeVisible();await expect(page.getByTestId('enemy-shocked').first()).toBeVisible();
 expect(await saved(page)).toEqual(first);
 await button(page,'繼續夜晚').click();await expect.poll(async()=>(await saved(page)).run.nightCombat?.elapsed??Infinity).toBeGreaterThan(first.run.nightCombat.elapsed);
});
