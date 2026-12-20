import {test,expect,type Page} from '@playwright/test';
import {defenseCatalog,combat16DefenseCatalog} from '../../src/data/defense';
import {canChooseEnhancement,defenseTransaction,defenseStats,validDefenseBoard,enhancementIds,type DefenseUnit,type DefenseContext,type DefenseSpec,type DefenseAction,type DefenseEnhancement} from '../../src/domain/defense';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {readGameSave} from '../../src/services/storage/gameSave';

const key='apocalypse-mart:save';
const c=defenseCatalog[0];
const unit=(level:number,type:string=c.type,slot=2):DefenseUnit=>({slot,type,level,hp:defenseCatalog.find(s=>s.type===type)!.maxHp[level-1]!,paidCost:11});
const context=(u:DefenseUnit):DefenseContext=>({money:10000,phase:'dusk',paused:false,finished:false,yardLevel:1,seed:123,board:{units:[unit(1,u.type,1),u],purchased:0,sold:0}});
const merge:DefenseAction={kind:'merge',from:1,to:2};
const choose=(id:string,replace?:string):DefenseAction=>({kind:'enhance',slot:2,enhancement:id,...(replace?{replace}:{})});
const apply=(s:DefenseContext,a:DefenseAction,catalog:readonly DefenseSpec[]=defenseCatalog)=>defenseTransaction(s,a,catalog).state;
const definitions:DefenseEnhancement[]=Array.from({length:7},(_,i)=>({id:'test-'+i,name:'test '+i,description:'',category:i%3===0?'performance':i%3===1?'element':'mechanism',bonus:{damage:i+1}}));
const extendedCatalog:readonly DefenseSpec[]=[{...c,enhancements:definitions}];

test('DEV-18 cap with temporary real catalog and no invented or zero-benefit candidates',()=>{
 const trial=(type:string,expected:number)=>{
  let u=unit(1,type);
  for(let next=2;next<=expected;next++){
   const start=context(u),up=apply(start,merge,combat16DefenseCatalog);
   expect(up).not.toBe(start);
   u=up.board.units[0]!;
   const p=u.pendingSpecial;
   if(p?.options[0])u=apply(up,choose(p.options[0]),combat16DefenseCatalog).board.units[0]!;
  }
  expect(u.level).toBe(expected);expect(u.pendingSpecial).toEqual({level:expected,options:[]});
  expect(canChooseEnhancement(u)).toBe(true);
  const b=context(u);expect(apply(b,merge)).toBe(b);expect(apply(b,choose('range'))).toBe(b);
  expect(apply(b,{kind:'sell',slot:2}).money).toBeGreaterThan(b.money);
 };
 trial('prototype-turret',4);trial('mortar-tower',7);trial('shock-tower',7);
 const a=context(unit(1)),up=apply(a,merge,combat16DefenseCatalog);
 expect(up.board.units[0]!.pendingSpecial?.options).toEqual(['firepower']);
 expect(apply(up,choose('range'))).toBe(up);
 const old={...unit(5),enhancement:'range',enhancementLevel:5};
 const b=apply(context(old),merge).board.units[0]!;
 expect(b).toMatchObject({level:6,enhancement:'range',enhancementLevel:5,specials:[]});
 expect(b.pendingSpecial).toBeUndefined();
 expect(defenseStats(b,defenseCatalog)?.range).toBe(2);
});
test('DEV-18 four unique slots, deterministic category picks, no bypass and explicit replacement at 15/20',()=>{
 let u=unit(1);const nodes=[2,4,7,10,15,20];
 for(let n=2;n<=20;n++){
  const from=context(u),a=apply(from,merge,extendedCatalog),next=a.board.units[0]!;
  expect(next.level).toBe(n);
  expect(apply(from,merge,extendedCatalog).board.units).toEqual(a.board.units);
  if(!nodes.includes(n)){expect(next.pendingSpecial).toBeUndefined();u=next;continue;}
  const pending=next.pendingSpecial!,before=enhancementIds(next);
  expect(pending.level).toBe(n);
  expect(pending.options).toHaveLength(3);
  if(n<=4)expect(pending.options.map(id=>definitions.find(e=>e.id===id)?.category)).toEqual(['performance','element','mechanism']);
  expect(pending.options.every(id=>!before.includes(id))).toBe(true);
  const pendingBoard=context(next);expect(apply(pendingBoard,merge,extendedCatalog)).toBe(pendingBoard);
  if(n>=15)expect(apply(a,choose(pending.options[0]!),extendedCatalog)).toBe(a);
  const b=apply(a,choose(pending.options[0]!,n>=15?before[0]:undefined),extendedCatalog);
  expect(b.money).toBe(a.money);u=b.board.units[0]!;
  expect(u.hp).toBe(next.hp);expect(u.paidCost).toBe(next.paidCost);expect(u.pendingSpecial).toBeUndefined();
  expect(enhancementIds(u)).toHaveLength(Math.min(nodes.indexOf(n)+1,4));
  expect(apply(b,choose(pending.options[0]!),extendedCatalog)).toBe(b);
  if(n>=15)expect(enhancementIds(u)).not.toContain(before[0]);
 }
});
test('DEV-18 V12 wire compatibility rejects malformed options without rewriting old or pending saves',()=>{
 const game=newGame(undefined,42),old:DefenseUnit={...unit(2),enhancement:'range'};
 const fresh=apply(context(unit(1)),merge).board.units[0]!;
 const read=(u:DefenseUnit)=>{
  const raw=JSON.stringify({...game,run:{...game.run,defense:{units:[u],purchased:0,sold:0}}});
  const w=globalThis as typeof globalThis&{window?:Window},prev=Object.getOwnPropertyDescriptor(w,'window');
  try {Object.defineProperty(w,'window',{value:{localStorage:{getItem:()=>raw}},configurable:true});return readGameSave();}
  finally {if(prev)Object.defineProperty(w,'window',prev);else Reflect.deleteProperty(w,'window');}
 };
 expect(read(old)).toMatchObject({kind:'valid',save:{run:{defense:{units:[old]}}}});
 expect(read(fresh)).toMatchObject({kind:'valid',save:{run:{defense:{units:[fresh]}}}});
 for(const bad of [{...fresh,pendingSpecial:{level:4,options:['firepower']}},{...fresh,pendingSpecial:{level:2,options:['firepower','firepower']}},{...fresh,specials:[{id:'firepower',level:2}]},{...fresh,pendingSpecial:{level:2,options:['unknown']}}]){
  expect(validDefenseBoard({units:[bad],purchased:0,sold:0},1,defenseCatalog)).toBe(false);expect(read(bad).kind).toBe('invalid');
 }
});

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
const dusk=(units:DefenseUnit[]):Run=>{
 const game=newGame(undefined,42);
 return {...game.run,phase:'dusk',trading:{...game.run.trading,closed:true},money:1000,defense:{units,purchased:0,sold:0}};
};
async function resume(page:Page,run:Run){
 const g=newGame(undefined,42);
 await page.goto('/');await page.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:key,s:{...g,run}});await page.reload();await button(page,'繼續遊戲').click();
}
async function shop(page:Page){await slot(page,2).click();await button(page,'選擇特殊強化').click();const d=page.getByTestId('enhancement-dialog');await expect(d).toBeVisible();return d;}
test('DEV-18 UI persisted choices, narrow dialog, failed write and explicit replacement',async({page},info)=>{
 const candidate:DefenseUnit={...unit(15,'mortar-tower'),specials:[{id:'firepower',level:2}],pendingSpecial:{level:15,options:['range']}};
 await resume(page,dusk([candidate]));
 let modal=await shop(page);
 await expect(modal.getByText('SPECIAL ENHANCEMENT')).toBeVisible();
 await expect(modal.getByRole('list',{name:'已使用的強化欄位'}).getByRole('listitem')).toHaveCount(4);
 await expect(button(page,'確認特殊強化')).toBeDisabled();
 const bounds=(await modal.boundingBox())!,vp=page.viewportSize()!;
 expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(vp.width+1);
 expect(bounds.y).toBeGreaterThanOrEqual(0);expect(bounds.y+bounds.height).toBeLessThanOrEqual(vp.height+1);
 await button(page,'射程強化｜原型射程 +1 格').click();await expect(button(page,'確認特殊強化')).toBeDisabled();
 await button(page,'移除 火力強化').click();await expect(modal.getByText('確認後會移除：火力強化')).toBeVisible();
 if(info.project.name==='preview')await info.attach('DEV-18 特殊強化替換確認',{body:await page.screenshot(),contentType:'image/png'});
 const before=await save(page);
 await page.evaluate(k=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(name,raw){if(name===k&&JSON.parse(raw).run.defense.units[0].specials?.some((obj:{id:string})=>obj.id==='range'))throw new DOMException('test quota','QuotaExceededError');return set.call(this,name,raw);};},key);
 await button(page,'確認特殊強化').click();await expect(modal.getByRole('alert')).toHaveText('存檔失敗，未執行');expect(await save(page)).toEqual(before);
 await button(page,'稍後選擇').click();await page.reload();await button(page,'繼續遊戲').click();
 modal=await shop(page);await expect(button(page,'射程強化｜原型射程 +1 格')).toBeVisible();await expect(button(page,'確認特殊強化')).toBeDisabled();expect(await save(page)).toEqual(before);
 await button(page,'射程強化｜原型射程 +1 格').click();await button(page,'移除 火力強化').click();await button(page,'確認特殊強化').click();
 await expect(modal).toHaveCount(0);
 const after=await save(page);expect(after.run.money).toBe(before.run.money);
 const {pendingSpecial:_old,...stored}=candidate;
 expect(after.run.defense.units[0]).toEqual({...stored,specials:[{id:'range',level:15}]});
});
test('DEV-18 UI night modal preserves manual pause and auto-resumes selected speed; no-options stays dismissible',async({page})=>{
 const a:DefenseUnit={...unit(4),specials:[{id:'firepower',level:2}],pendingSpecial:{level:4,options:[]}};
 const archived=advanceRun(dusk([a]));
 await resume(page,{...archived,nightCombat:{...archived.nightCombat!,enhancements:undefined},defensePaused:true});
 let modal=await shop(page);await expect(modal.getByTestId('enhancement-empty')).toBeVisible();await expect(button(page,'確認特殊強化')).toBeDisabled();
 const paused=await save(page);await button(page,'稍後選擇').click();
 expect(await save(page)).toEqual(paused);await expect(button(page,'繼續夜晚')).toBeVisible();
 await button(page,'繼續夜晚').click();await button(page,'戰鬥速度').click();await expect(button(page,'戰鬥速度')).toHaveText('2×');
 modal=await shop(page);const elapsed=(await save(page)).run.nightCombat.elapsed;
 await page.waitForTimeout(360);expect((await save(page)).run.nightCombat.elapsed).toBe(elapsed);
 await button(page,'稍後選擇').click();await expect(modal).toHaveCount(0);await expect(button(page,'戰鬥速度')).toHaveText('2×');
 await expect.poll(async()=>(await save(page)).run.nightCombat.elapsed).toBeGreaterThan(elapsed);
 expect((await save(page)).run.defense.units[0].pendingSpecial).toEqual({level:4,options:[]});
});
