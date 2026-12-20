import {test,expect,type Page} from '@playwright/test';
import {defenseTransaction,previewDefenseMerge,mergeFee,defenseRefund,emptyDefense,type DefenseUnit,type DefenseContext} from '../../src/domain/defense';
import {defenseCatalog,deploymentCatalog} from '../../src/data/defense';
import {actDefense} from '../../src/domain/defenseSession';
import {freePurchase,fundedRun,reimburseTestPurchase} from '../../src/domain/devSettings';
import {newGame,advanceRun} from '../../src/domain/session';
import {dailyStatement} from '../../src/domain/economy';
import {validDevSave} from '../../src/services/storage/gameSave';
const catalog=defenseCatalog;
const unit=(slot:number,level=1,type='prototype-turret',damage=0,paidCost?:number):DefenseUnit=>{
 const spec=catalog.find(s=>s.type===type)!;
 return {slot,type,level,hp:spec.maxHp[level-1]!-damage,paidCost:paidCost??spec.price*2**(level-1)};
};
const ctx=(units:DefenseUnit[],money=300):DefenseContext=>({money,yardLevel:1,phase:'dusk',paused:false,finished:false,board:{...emptyDefense(),units}});
const merge=(s:DefenseContext,from=1,to=2)=>defenseTransaction(s,{kind:'merge',from,to},catalog);
test('dev15 fee table, actual investments, damage and refunds across all three equipment types',()=>{
 for(const spec of deploymentCatalog){
  for(let level=1;level<20;level++){
   const main={...unit(2,level,spec.type,7,123),...(level>=5?{enhancement:spec.enhancements[0]!.id,enhancementLevel:Math.floor(level/5)*5}:{})};
   const material=unit(1,1,spec.type,3,0);
   const fee=Math.round(spec.price*.12*(level-1)**2/5)*5;
   expect(mergeFee(spec.price,level)).toBe(fee);
   const s=ctx([material,main],fee);
   const plan=previewDefenseMerge(s,1,2,catalog);expect(plan.ok).toBe(true);
   const next=merge(s).state;expect(next.money).toBe(0);expect(next.board.purchased).toBe(fee);
   expect(next.board.units).toMatchObject([{...main,level:level+1,hp:spec.maxHp[level]!-10,paidCost:123+fee,specials:[]}]);
   expect(plan.upgraded).toEqual(next.board.units[0]);
   expect(defenseRefund(next.board.units[0]!,'dusk')).toBe(123+fee);
   expect(defenseRefund(next.board.units[0]!,'night')).toBe(Math.floor((123+fee)/2));
   expect(merge(next).state).toBe(next);
  }
 }
});
test('dev15 rejects unaffordable, invalid sources, pending enhancement, retired, overflows and damage',()=>{
 const a=ctx([unit(1),unit(2,4)],39);expect(previewDefenseMerge(a,1,2,catalog)).toMatchObject({ok:false,fee:40,reason:'物資券不足'});expect(merge(a).state).toBe(a);
 for(const s of [
  ctx([unit(1,2),unit(2,2)]),ctx([unit(1),unit(2,1,'mortar-tower')]),ctx([unit(1),unit(2,20)]),ctx([unit(1),unit(2,5)]),
  ctx([unit(1,1,'prototype-guard'),unit(2,1,'prototype-guard')]),ctx([unit(1,1,'prototype-turret',100),unit(2)]),
  ctx([unit(1,1,'prototype-turret',99),unit(2,1,'prototype-turret',99)]),
  ctx([unit(1,1,'prototype-turret',0,Number.MAX_SAFE_INTEGER),unit(2)]),
  {...a,money:-1}, {...a,money:1000,paused:true}, {...a,money:1000,phase:'day' as const}
 ])expect(merge(s).state).toBe(s);
 const free=ctx([unit(1),unit(2)],-10);expect(merge(free).state.money).toBe(-10);
});
test('dev15 paid merge recorded in day ledger, V12 save and free toolbox acquisition cannot inflate refunds',()=>{
 const game=newGame(undefined,42);
 let run={...game.run,phase:'dusk' as const,trading:{...game.run.trading,closed:true},defense:ctx([unit(1),unit(2,3,'prototype-turret',0,99)]).board};
 let next=actDefense(run,{kind:'merge',from:1,to:2}).run;
 expect(next.money).toBe(run.money-15);expect(next.defense?.purchased).toBe(15);expect(dailyStatement(next).defensePurchased).toBe(15);
 expect(validDevSave({...game,run:{...next,devTest:true}})).toBe(true);
 const night=advanceRun(run);next=actDefense(night,{kind:'merge',from:1,to:2}).run;expect(next.nightCombat?.stats.merges).toBe(1);expect(next.money).toBe(night.money-15);
 const original={...run,devTest:true as const,devSettings:{freePurchase:true as const},money:0,defense:emptyDefense()};
 expect(freePurchase(original)).toBe(true);const funded=fundedRun(original);
 const purchased=reimburseTestPurchase(original,funded,actDefense(funded,{kind:'purchase',orders:[{type:'prototype-turret',slot:1},{type:'prototype-turret',slot:2}]}).run);
 expect(purchased.money).toBe(0);expect(purchased.defense?.units.map(u=>u.paidCost)).toEqual([0,0]);expect(purchased.devCashDelta).toBe(70);
 const merged=actDefense(purchased,{kind:'merge',from:1,to:2}).run;
 expect(merged.defense?.units[0]?.paidCost).toBe(0);expect(actDefense(merged,{kind:'sell',slot:2}).run.money).toBe(0);
 expect(validDevSave({...game,run:merged})).toBe(true);
});
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const save=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const slot=(page:Page,n:number)=>page.getByTestId('defense-slot-'+n);
async function open(page:Page,cash:number){
 const game=newGame(undefined,42);
 const run={...game.run,phase:'dusk',money:cash,trading:{...game.run.trading,closed:true},defense:ctx([unit(1,1,'prototype-turret',10,35),unit(2,4,'prototype-turret',20,123)]).board};
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:{...game,run}});await page.reload();await button(page,'繼續遊戲').click();
}
async function drag(page:Page){
 await expect(slot(page,1)).toBeVisible();await expect(slot(page,2)).toBeVisible();
 const a=(await slot(page,1).boundingBox())!,b=(await slot(page,2).boundingBox())!;
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
}
test('dev15 UI quote cancellation, reload, exact funds, revised milestone and sale',async({page},info)=>{
 await page.setViewportSize({width:320,height:650});await open(page,40);const before=await save(page);
 await drag(page);const dialog=page.getByTestId('merge-dialog');await expect(dialog).toBeVisible();await expect(dialog).toContainText('Lv.4 → 5');await expect(dialog).toContainText('額外合成費');await expect(dialog).toContainText('物資券 40');await expect(dialog).toContainText('本次不解鎖特殊強化');
 expect(await save(page)).toEqual(before);
 const box=(await dialog.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(320.5);expect(box.y+box.height).toBeLessThanOrEqual(650.5);
 if(info.project.name==='preview')await info.attach('DEV-15 合成實際介面',{body:await page.screenshot(),contentType:'image/png'});
 await button(page,'取消合成').click();expect(await save(page)).toEqual(before);
 await drag(page);await page.reload();await button(page,'繼續遊戲').click();await expect(dialog).toHaveCount(0);expect(await save(page)).toEqual(before);
 await drag(page);await button(page,'確認合成').evaluate(b=>{(b as HTMLButtonElement).click();(b as HTMLButtonElement).click();});await expect(dialog).toHaveCount(0);await expect(slot(page,1)).toContainText('空格');await expect(slot(page,2)).toContainText('Lv.5');
 const after=await save(page);expect(after.run.money).toBe(0);expect(after.run.defense.purchased).toBe(40);expect(after.run.defense.units).toEqual([{slot:2,type:'prototype-turret',level:5,hp:catalog[0].maxHp[4]!-30,paidCost:198,specials:[]}]);
 await expect(page.getByTestId('enhancement-dialog')).toHaveCount(0);await slot(page,2).click();await button(page,'出售設備・198 物資券').click();await button(page,'確認移除').click();expect((await save(page)).run.money).toBe(198);
});
test('dev15 UI insufficient funds stays disabled and unchanged, failed save is atomic',async({page})=>{
 await open(page,39);const before=await save(page);await drag(page);const dialog=page.getByTestId('merge-dialog');await expect(dialog.getByRole('alert')).toHaveText('物資券不足');await expect(button(page,'確認合成')).toBeDisabled();await button(page,'取消合成').click();expect(await save(page)).toEqual(before);
 await open(page,40);const exact=await save(page);await drag(page);await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('blocked');};});
 await button(page,'確認合成').click();await expect(dialog.getByRole('alert')).toHaveText('存檔失敗，未執行');expect(await save(page)).toEqual(exact);
});
