import {test,expect,type Page} from '@playwright/test';
import {defenseTransaction,defenseStats,validDefenseBoard,type DefenseContext} from '../../src/domain/defense';
import {defenseCatalog} from '../../src/data/defense';
import {newGame} from '../../src/domain/session';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const unit=(slot:number,level=2,hp=100)=>({slot,type:'prototype-turret',level,hp,paidCost:level===1?35:70});
const ctx=(units:ReturnType<typeof unit>[]):DefenseContext=>({money:-5,yardLevel:1,phase:'dusk',paused:false,finished:false,board:{units,purchased:0,sold:0}});
const choose=(s:DefenseContext,slot:number,enhancement:string)=>defenseTransaction(s,{kind:'enhance',slot,enhancement},defenseCatalog);
async function fixture(page:Page,units:unknown[],phase='morning',paused=false){
 const game=newGame(undefined,42);const s={...game,run:{...game.run,phase,trading:{...game.run.trading,closed:phase!=='morning'},defense:{units,purchased:0,sold:0},...(paused?{defensePaused:true}:{})}};
 await page.goto('/');await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key,s});await page.reload();
}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
test('single free enhancement changes derived stats without changing HP, cash or cost',()=>{
 const s=ctx([unit(1)]);const next=choose(s,1,'firepower').state;
 expect(next.money).toBe(-5);expect(next.board).toEqual({...s.board,units:[{...unit(1),enhancement:'firepower'}]});
 expect(defenseStats(next.board.units[0]!,defenseCatalog)).toMatchObject({damage:24,range:2});
 expect(choose(next,1,'range').state).toBe(next);expect(choose(s,1,'resistance').state).toBe(s);
 expect(choose(ctx([unit(1,1)]),1,'firepower').reason).toContain('Lv.2');
 const dead=ctx([unit(1,2,0)]);expect(choose(dead,1,'firepower').state).toBe(dead);
 for(const blocked of [{...s,paused:true},{...s,finished:true},{...s,phase:'day' as const},{...s,phase:'midnight' as const}])expect(choose(blocked,1,'firepower').state).toBe(blocked);
});
test('next merge clears enhancements, preserves damage and permits new selection',()=>{
 const s=ctx([unit(1,2,140),unit(2,2,150)]);
 const a=choose(choose(s,1,'firepower').state,2,'range').state;
 const merged=defenseTransaction(a,{kind:'merge',from:1,to:2},defenseCatalog).state;
 expect(merged.board.units).toEqual([{slot:2,type:'prototype-turret',level:3,hp:210,paidCost:140}]);
 expect(merged.money).toBe(s.money);const upgraded=choose(merged,2,'range').state;
 expect(defenseStats(upgraded.board.units[0]!,defenseCatalog)).toMatchObject({damage:36,range:3});
 expect(choose(upgraded,2,'firepower').state).toBe(upgraded);
});
test('invalid enhancements rejected by board validation',()=>{
 const s=ctx([unit(1)]);for(const enhancement of ['unknown','control',''])expect(validDefenseBoard({...s.board,units:[{...unit(1),enhancement}]},1,defenseCatalog)).toBe(false);
 expect(validDefenseBoard({...s.board,units:[{...unit(1,1),enhancement:'range'}]},1,defenseCatalog)).toBe(false);
 expect(validDefenseBoard({...s.board,units:[{...unit(1),enhancement:'range'}]},1,defenseCatalog)).toBe(true);
});
test('enhancement UI preserves selection after refresh and shows updated stats',async({page})=>{
 await fixture(page,[unit(1)]);await button(page,'繼續遊戲').click();
 const before=await save(page);
 await button(page,'火力強化｜原型傷害 +5').click();
 await expect(page.getByTestId('defense-enhancement')).toContainText('火力強化');
 await expect(page.getByLabel('原型屬性')).toContainText('傷害 24');
 const after=await save(page);expect(after.run.money).toBe(before.run.money);expect(after.run.defense.units[0]).toEqual({...unit(1),enhancement:'firepower'});
 await resume(page);await expect(slot(page,1)).toContainText('火力強化');
 await expect(button(page,'射程強化｜原型射程 +1 格')).toHaveCount(0);
 expect(await save(page)).toEqual(after);
});
test('night pause blocks enhancement and invalid saved choice is not overwritten',async({page})=>{
 await fixture(page,[unit(1)],'night',true);await button(page,'繼續遊戲').click();
 const paused=await save(page);await expect(button(page,'火力強化｜原型傷害 +5')).toBeDisabled();
 expect(await save(page)).toEqual(paused);await button(page,'繼續夜晚').click();await button(page,'射程強化｜原型射程 +1 格').click();
 await expect(page.getByTestId('defense-enhancement')).toContainText('射程強化');
 const bad=await save(page);bad.run.defense.units[0].enhancement='control';
 await page.evaluate(({key,bad})=>localStorage.setItem(key,JSON.stringify(bad)),{key,bad});await page.reload();
 await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await save(page)).toEqual(bad);
});
test('320px defense controls stay inside panel and expose invalid merge reason',async({page})=>{
 await page.setViewportSize({width:320,height:720});await fixture(page,[unit(1),{slot:2,type:'prototype-guard',level:2,hp:120,paidCost:40}]);await button(page,'繼續遊戲').click();
 await page.getByLabel('目標格位',{exact:true}).selectOption('2');
 await expect(button(page,'合成設備')).toBeDisabled();await expect(page.getByTestId('defense-transfer-reason')).toHaveText('須為同種同級設備');
 const panel=page.getByRole('region',{name:'防禦設備',exact:true});await expect(panel).toBeVisible();
 const fit=await panel.evaluate(el=>{const outer=el.getBoundingClientRect();return [...el.querySelectorAll('button,select')].every(c=>{const r=c.getBoundingClientRect();return r.left>=outer.left-1&&r.right<=outer.right+1;});});
 expect(fit).toBe(true);await button(page,'火力強化｜原型傷害 +5').click();await expect(slot(page,1)).toContainText('火力強化');
});
