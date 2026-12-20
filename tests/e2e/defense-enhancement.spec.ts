import {enterDeployment} from './phaseHelpers';
import {test,expect,type Page} from '@playwright/test';
import {defenseTransaction,defenseStats,validDefenseBoard,canChooseEnhancement,type DefenseContext} from '../../src/domain/defense';
import {defenseCatalog,prototypeMaxLevel} from '../../src/data/defense';
import {newGame} from '../../src/domain/session';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const unit=(slot:number,level=5,hp=defenseCatalog[0].maxHp[level-1]!)=>({slot,type:'prototype-turret',level,hp,paidCost:35*2**(level-1)});
const ctx=(units:ReturnType<typeof unit>[]):DefenseContext=>({money:-5,yardLevel:1,phase:'dusk',paused:false,finished:false,board:{units,purchased:0,sold:0}});
const choose=(s:DefenseContext,slot:number,enhancement:string)=>defenseTransaction(s,{kind:'enhance',slot,enhancement},defenseCatalog);
const merge=(s:DefenseContext,from:number,to:number)=>defenseTransaction(s,{kind:'merge',from,to},defenseCatalog).state;
async function fixture(page:Page,units:unknown[],phase='morning',paused=false,money=300){
 const game=newGame(undefined,42);const s={...game,run:{...game.run,phase,money,trading:{...game.run.trading,closed:phase!=='morning'},defense:{units,purchased:0,sold:0},...(paused?{defensePaused:true}:{})}};
 await page.goto('/');await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key,s});await page.reload();
}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();await enterDeployment(page);}
async function drag(page:Page,from:number,to:number){
 await slot(page,from).scrollIntoViewIfNeeded();await slot(page,to).scrollIntoViewIfNeeded();
 const a=(await slot(page,from).boundingBox())!,b=(await slot(page,to).boundingBox())!;
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
}
test('free enhancement only every five levels, no HP, cash or cost change',()=>{
 const s=ctx([unit(1,5,100)]);const next=choose(s,1,'firepower').state;
 expect(next.money).toBe(-5);expect(next.board).toEqual({...s.board,units:[{...unit(1,5,100),enhancement:'firepower',enhancementLevel:5}]});
 expect(defenseStats(next.board.units[0]!,defenseCatalog)).toMatchObject({damage:defenseCatalog[0].stats[4]!.damage+5,range:2,globalRange:true});
 expect(choose(next,1,'range').state).toBe(next);expect(choose(s,1,'resistance').state).toBe(s);
 for(const l of [1,2,3,4,6,9,11]){const not=ctx([unit(1,l)]);expect(choose(not,1,'firepower').state).toBe(not);}
 const dead=ctx([unit(1,5,0)]);expect(choose(dead,1,'firepower').state).toBe(dead);
 for(const blocked of [{...s,paused:true},{...s,finished:true},{...s,phase:'day' as const},{...s,phase:'midnight' as const}])expect(choose(blocked,1,'firepower').state).toBe(blocked);
});
test('legacy choices carry forward; a new slot does not replace a grandfathered choice',()=>{
 const max=defenseCatalog[0].maxHp[4]!;
 const s={...ctx([unit(1,1,80),unit(2,5,max-10)]),money:1000};
 expect(choose(s,2,'range').state).toBe(s);
 const a={...s,board:{...s.board,units:[unit(1,1,80),{...unit(2,5,max-10),enhancement:'range',enhancementLevel:5}]}};
 const merged=merge(a,1,2);
 expect(merged.board.units).toEqual([{slot:2,type:'prototype-turret',level:6,hp:defenseCatalog[0].maxHp[5]!-30,paidCost:660,enhancement:'range',enhancementLevel:5,specials:[]}]);
 // Historical 560 and 35 are carried forward; only this new merge fee is 65.
 expect(merged.money).toBe(s.money-65);expect(merged.board.purchased).toBe(65);
 expect(merge(merged,1,2)).toBe(merged);expect(choose(merged,2,'firepower').state).toBe(merged);
 const nine={...ctx([unit(1,1),unit(2,9)]),money:1000,board:{...s.board,units:[unit(1,1),{...unit(2,9),enhancement:'range',enhancementLevel:5}]}};
 const ten=merge(nine,1,2);expect(ten.board.units[0]!.level).toBe(10);expect(canChooseEnhancement(ten.board.units[0]!)).toBe(true);
 expect(ten.money).toBe(nine.money-270);expect(ten.board.purchased).toBe(270);expect(ten.board.units[0]!.paidCost).toBe(9265);
 const pending=ten.board.units[0]!.pendingSpecial!;expect(pending.options).toContain('machine-burn');expect(pending.options).not.toContain('firepower');
 const upgraded=choose(ten,2,'machine-burn').state;expect(upgraded.board.units[0]).toMatchObject({enhancement:'range',enhancementLevel:5,specials:[{id:'machine-burn',level:10}]});
 expect(upgraded.money).toBe(ten.money);expect(upgraded.board.purchased).toBe(270);expect(upgraded.board.units[0]!.paidCost).toBe(9265);
 expect(defenseStats(upgraded.board.units[0]!,defenseCatalog)).toMatchObject({damage:defenseCatalog[0].stats[9]!.damage,range:2,globalRange:true,special:{burn:1}});
 expect(choose(upgraded,2,'range').state).toBe(upgraded);
});
test('validate milestones, old enhancement compatibility and prototype cap',()=>{
 const s=ctx([unit(1)]);for(const enhancement of ['unknown','control',''])expect(validDefenseBoard({...s.board,units:[{...unit(1),enhancement}]},1,defenseCatalog)).toBe(false);
 for(const enhancementLevel of [2,4,6,10])expect(validDefenseBoard({...s.board,units:[{...unit(1),enhancement:'range',enhancementLevel}]},1,defenseCatalog)).toBe(false);
 expect(validDefenseBoard({...s.board,units:[{...unit(1,2),enhancement:'range'}]},1,defenseCatalog)).toBe(true);
 expect(validDefenseBoard({...s.board,units:[{...unit(1),enhancement:'range',enhancementLevel:5}]},1,defenseCatalog)).toBe(true);
 const capped=ctx([unit(1,prototypeMaxLevel),unit(2,prototypeMaxLevel)]);expect(merge(capped,1,2)).toBe(capped);
});
test('drag to Lv2 opens a new choice; confirmation and cost persist after refresh',async({page})=>{
 await fixture(page,[unit(1,1),unit(2,1)]);await button(page,'繼續遊戲').click();await enterDeployment(page);
 await slot(page,2).click();await expect(button(page,'選擇特殊強化')).toHaveCount(0);await button(page,'關閉設備詳情').click();
 await drag(page,1,2);await button(page,'確認合成').click();await expect(page.getByRole('dialog',{name:'選擇特殊強化'})).toBeVisible();
 await expect(button(page,'確認特殊強化')).toBeDisabled();
 await button(page,'燃燒彈｜點燃主目標 3 秒，每秒造成基礎 DPS 的 10%').click();await button(page,'確認特殊強化').click();await expect(slot(page,2)).toContainText('燃燒彈');
 const after=await save(page);expect(after.run.money).toBe(300);expect(after.run.defense.units[0]).toMatchObject({level:2,paidCost:70,specials:[{id:'machine-burn',level:2}]});
 await resume(page);await slot(page,2).click();await expect(page.getByTestId('defense-enhancement')).toContainText('燃燒彈');
 await expect(button(page,'選擇特殊強化')).toHaveCount(0);expect(await save(page)).toEqual(after);
});
test('night pause blocks enhancement and invalid saved choice is not overwritten',async({page})=>{
 await fixture(page,[unit(1)],'night',true);await button(page,'繼續遊戲').click();await enterDeployment(page);
 const paused=await save(page);await expect(slot(page,1)).toBeEnabled();await slot(page,1).click();await expect(page.getByRole('dialog',{name:'設備詳情'})).toBeVisible();await expect(button(page,'射程強化｜全地圖射程已涵蓋；替代效果待定')).toHaveCount(0);await button(page,'關閉設備詳情').click();expect(await save(page)).toEqual(paused);
 await button(page,'繼續夜晚').click();await slot(page,1).click();await button(page,'選擇特殊強化').click();await expect(button(page,'射程強化｜全地圖射程已涵蓋；替代效果待定')).toHaveCount(0);await button(page,'火力強化｜原型傷害 +5').click();await button(page,'確認特殊強化').click();
 await expect(slot(page,1)).toContainText('火力強化');
 const bad=await save(page);bad.run.defense.units[0].enhancementLevel=4;
 await page.evaluate(({key,bad})=>localStorage.setItem(key,JSON.stringify(bad)),{key,bad});await page.reload();
 await expect(button(page,'繼續遊戲')).toBeDisabled();expect(await save(page)).toEqual(bad);
});
test('320px direct controls fit and invalid drag does not open dialog or mutate save',async({page})=>{
 await page.setViewportSize({width:320,height:720});await fixture(page,[unit(1),{slot:2,type:'prototype-guard',level:5,hp:100,paidCost:320}]);await button(page,'繼續遊戲').click();await enterDeployment(page);
 const before=await save(page);await drag(page,1,2);await expect(page.getByTestId('defense-notice')).toHaveText('須為同種類設備');
 await expect(page.getByRole('dialog')).toHaveCount(0);expect(await save(page)).toEqual(before);
 const panel=page.getByRole('region',{name:'防禦設備',exact:true});await expect(panel).toBeVisible();
 const fit=await panel.evaluate(el=>{const outer=el.getBoundingClientRect();return Array.from(el.querySelectorAll('button')).every(c=>{const r=c.getBoundingClientRect();return r.left>=outer.left-1&&r.right<=outer.right+1;});});
 expect(fit).toBe(true);await slot(page,1).click();await expect(page.getByRole('dialog')).toBeVisible();
 const dialog=await page.getByRole('dialog').boundingBox();expect(dialog!.width).toBeLessThanOrEqual(320);
 await button(page,'選擇特殊強化').click();await button(page,'火力強化｜原型傷害 +5').click();await button(page,'確認特殊強化').click();await expect(slot(page,1)).toContainText('火力強化');
});
test('old Lv2 enhancement remains; Lv10 can choose later after dismissing prompt',async({page})=>{
 await fixture(page,[{...unit(1,2),enhancement:'firepower'},unit(2,1),{...unit(3,9),enhancement:'range',enhancementLevel:5}],'morning',false,1000);
 await button(page,'繼續遊戲').click();await enterDeployment(page);await expect(slot(page,1)).toContainText('火力強化');
 await drag(page,2,3);await button(page,'確認合成').click();await expect(page.getByRole('dialog',{name:'選擇特殊強化'})).toBeVisible();
 await button(page,'稍後選擇').click();await expect(slot(page,3)).toContainText('可選強化');await resume(page);
 await slot(page,3).click();await button(page,'選擇特殊強化').click();await button(page,'燃燒彈｜點燃主目標 3 秒，每秒造成基礎 DPS 的 10%').click();await button(page,'確認特殊強化').click();
 expect((await save(page)).run.defense.units.find((u:{slot:number})=>u.slot===3)).toMatchObject({level:10,enhancement:'range',enhancementLevel:5,specials:[{id:'machine-burn',level:10}]});
});
