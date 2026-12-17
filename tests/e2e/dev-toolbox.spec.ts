import {editPurchaseCart,previewPurchase} from '../../src/domain/purchaseCart';
import {expect,test,type Page} from '@playwright/test';
import {makeTestSave,planDevAction,presets,type DevAction} from '../../src/domain/devToolbox';
import {advanceRun,newGame,type GameSave} from '../../src/domain/session';
import {validDevSave} from '../../src/services/storage/gameSave';
import {debtStreak,dailyStatement} from '../../src/domain/economy';
import {constructionOf} from '../../src/domain/construction';
import {gateMax,yardSlots} from '../../src/config/construction';
import {combatSchedule,waveSchedule,zombieSpec,defaultTuning,combatTotals} from '../../src/domain/nightCombat';
import {tickDefense} from '../../src/domain/defenseSession';
import {currentOrder,changeCart,deliverGoods} from '../../src/domain/checkout';
import {bagsOf} from '../../src/domain/bags';
import {products} from '../../src/data/products';
const initial=()=>makeTestSave(newGame(undefined,123));
function apply(save:GameSave,action:DevAction){
 const result=planDevAction(save,action);
 if(!result.ok)throw Error(result.reason);
 expect(result.changes.length).toBeGreaterThan(0);
 expect(validDevSave(result.save),JSON.stringify(action)).toBe(true);
 return result.save;
}
test('dev toolbox legal debt history, real seventh day bankruptcy and money outside revenue',()=>{
 let s=initial();const original=JSON.stringify(s);
 s=apply(s,{kind:'cash',value:-1000});
 expect(dailyStatement(s.run)).toMatchObject({openingCash:300,closingCash:-1000,cashChange:0,profit:0,testCashAdjustment:-1300,test:true});
 s=apply(s,{kind:'preset',id:'bankruptEdge'});
 expect(s.run.day).toBe(7);expect(debtStreak(s.run.economy.history)).toBe(6);expect(s.run.economy.history.every(r=>r.test)).toBe(true);
 s=apply(s,{kind:'phase',value:'night'});s=apply(s,{kind:'victory'});
 let run=advanceRun(s.run);run=advanceRun(run);
 expect(run.finished).toBe(true);expect(run.economy.outcome).toBe('bankrupt');expect(run.economy.history.at(-1)).toMatchObject({day:7,debtDays:7,test:true});
 expect(validDevSave({...s,run})).toBe(true);
 expect(JSON.stringify(initial())).toBe(original);
 s=apply({...s,run},{kind:'day',value:2});expect(s.run.finished).toBe(false);expect(s.run.economy.history).toHaveLength(0);expect(s.run.supplier.day).toBe(2);
});
test('dev toolbox all presets, downgrade, durability, removal, yard and shelf safety',()=>{
 let s=initial();s=apply(s,{kind:'cash',value:100000});s=apply(s,{kind:'yard',value:7});
 for(let i=0;i<14;i++)s=apply(s,{kind:'createUnit',type:'prototype-turret'});
 s=apply(s,{kind:'unitLevel',slot:1,value:10});s=apply(s,{kind:'enhancement',slot:1,value:'firepower'});s=apply(s,{kind:'unitHp',slot:1,value:200});
 s=apply(s,{kind:'unitLevel',slot:1,value:4});const unit=s.run.defense!.units[0]!;
 expect(unit.enhancement).toBeUndefined();expect(unit.hp).toBeLessThanOrEqual(360);
 s=apply(s,{kind:'shelf',value:20});for(const p of products)s=apply(s,{kind:'stock',id:p.id,value:10});
 const shrink=planDevAction(s,{kind:'shelf',value:10});expect(shrink.ok).toBe(false);
 s=apply(s,{kind:'stock',id:'paper-bag',value:30});
 for(const [id] of presets){const next=apply(s,{kind:'preset',id});expect(next.run.devTest).toBe(true);if(id==='shortage')expect([next.run.inventory.items.length,bagsOf(next.run).quantity]).toEqual([0,0]);}
 const result=planDevAction(s,{kind:'yard',value:1});expect(result.ok).toBe(true);if(result.ok){expect(result.changes.join(' ')).toContain('移除無法安置設備');expect(result.save.run.defense!.units).toHaveLength(yardSlots(1));expect(result.save.run.money).toBe(s.run.money);}
 s=apply(s,{kind:'unitHp',slot:1,value:0});expect(s.run.defense!.units[0]!.hp).toBe(0);
 s=apply(s,{kind:'removeUnit',slot:1});expect(s.run.defense!.units.some(u=>u.slot===1)).toBe(false);expect(s.run.defense!.sold).toBe(0);
});
test('dev toolbox battle modifiers are real, distinct gate destruction and breach, saved combat validates',()=>{
 let s=initial();s=apply(s,{kind:'cash',value:900});s=apply(s,{kind:'phase',value:'night'});s=apply(s,{kind:'createUnit',type:'prototype-turret'});
 s=apply(s,{kind:'factor',key:'enemyCount',value:2});s=apply(s,{kind:'factor',key:'enemyHp',value:2});
 s=apply(s,{kind:'factor',key:'enemyDamage',value:0});s=apply(s,{kind:'factor',key:'towerDamage',value:0});
 const tuning=s.run.devCombat!;
 expect(waveSchedule(1,2,tuning)).toHaveLength(30);expect(zombieSpec('walker',1,2,tuning).hp).toBe(24);
 let run=s.run;for(let i=0;i<120;i++){run=tickDefense(run);expect(validDevSave({...s,run})).toBe(true);}
 expect(combatTotals(run.nightCombat!.stats).damage).toBe(0);expect(constructionOf(run).gateHp).toBe(100);
 s=apply({...s,run},{kind:'gateHp',value:0});expect(s.run.phase).toBe('night');expect(s.run.money).toBe(900);expect(s.run.battleResult).toBeUndefined();
 s=apply(s,{kind:'breach'});expect(s.run.money).toBe(300);expect(constructionOf(s.run).gateHp).toBe(Math.floor(gateMax(1)*.8));expect(s.run.battleResult).toMatchObject({outcome:'breached',test:true,repairCost:600,tuning});
 s=apply(s,{kind:'resetRules'});expect(s.run.devCombat??defaultTuning).toEqual(defaultTuning);
});
test('dev toolbox actual customer count, budgets, receipts, processing and stock changes',()=>{
 let s=initial();const empty=apply(s,{kind:'customers',value:0});const closed=advanceRun(empty.run);expect(closed.phase).toBe('dusk');expect(validDevSave({...empty,run:closed})).toBe(true);s=apply(s,{kind:'customers',value:18});expect(s.run.trading.orderIds).toHaveLength(18);
 s=apply(s,{kind:'budget',index:0,value:100});s=apply(s,{kind:'rating',index:0,value:'不滿意'});
 s=apply(s,{kind:'stock',id:'water',value:10});let run=advanceRun(s.run);
 expect(currentOrder(run.trading)?.budget).toBe(100);
 run=changeCart(run,'water',true);const sold=deliverGoods(run,'counter','water');expect(sold.receipt).toMatchObject({rating:'不滿意',mode:'exact'});expect(validDevSave({...s,run:sold.run})).toBe(true);
 s=apply({...s,run:sold.run},{kind:'reaction',index:1,value:'reject'});expect(s.run.trading.test?.reactions?.[1]).toBe('reject');
 s=apply(s,{kind:'resetRules'});expect(s.run.trading.test?.ratings?.[0]).toBe('不滿意');expect(s.run.trading.test?.reactions?.[1]).toBeUndefined();
 s=apply(s,{kind:'day',value:2});s=apply(s,{kind:'processing',enabled:true});expect(dailyStatement(s.run).equipment).toBeUndefined();
 s=apply(s,{kind:'day',value:3});expect(s.run.trading.orderModel).toBe(4);
 s=apply(s,{kind:'processing',enabled:false});expect(s.run.processing).toBeUndefined();expect(s.run.trading.orderModel).toBe(2);
});
test('dev toolbox positive controls and real spawn pause, manual spawn, immunity, free procurement',()=>{
 let s=initial();s=apply(s,{kind:'cash',value:0});s=apply(s,{kind:'switch',key:'freePurchase',enabled:true});
 let run=editPurchaseCart(s.run,'water',1);const order=previewPurchase(run);
 expect(order.bought).toBe(1);expect(order.spent).toBe(0);expect(order.run.money).toBe(0);expect(dailyStatement(order.run).procurement).toBeGreaterThan(0);
 expect(dailyStatement(order.run).testCashAdjustment).toBeGreaterThan(-300);expect(validDevSave({...s,run:order.run})).toBe(true);
 s=apply({...s,run:order.run},{kind:'phase',value:'night'});s=apply(s,{kind:'speed',value:10});s=apply(s,{kind:'switch',key:'freezeSpawn',enabled:true});
 run=tickDefense(s.run,10);expect(run.nightCombat!.elapsed).toBe(1000);expect(run.nightCombat!.spawnClock).toBe(0);expect(validDevSave({...s,run})).toBe(true);
 s=apply({...s,run},{kind:'spawn',type:'giant',count:3});s=apply(s,{kind:'switch',key:'freezeSpawn',enabled:false});s=apply(s,{kind:'switch',key:'freezeMovement',enabled:true});
 run=tickDefense(s.run);expect(run.nightCombat!.enemies.map(e=>e.kind)).toEqual(['giant','giant','giant']);expect(combatSchedule(1,2,undefined,run.nightCombat!.extraSpawns)).toHaveLength(18);
 expect(validDevSave({...s,run})).toBe(true);const y=run.nightCombat!.enemies[0]!.y;run=tickDefense(run,10);expect(run.nightCombat!.enemies[0]!.y).toBe(y);
 s=apply({...s,run},{kind:'switch',key:'freezeMovement',enabled:false});s=apply(s,{kind:'switch',key:'gateImmune',enabled:true});
 run=s.run;for(let i=0;i<30;i++){run=tickDefense(run,10);expect(validDevSave({...s,run})).toBe(true);}expect(constructionOf(run).gateHp).toBe(100);
 s=apply({...s,run},{kind:'clearEnemies'});expect(s.run.nightCombat!.enemies).toHaveLength(0);
 s=apply(s,{kind:'resetRules'});expect(s.run.devSettings).toBeUndefined();expect(s.run.nightCombat!.elapsed).toBe(0);
});
const formalKey='apocalypse-mart:save',devKey='apocalypse-mart:dev-toolbox';
const testState=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),devKey);
const open=async(page:Page)=>{await page.getByRole('button',{name:'開啟 DEV TOOLBOX（測試模式）'}).click();await expect(page.getByRole('dialog',{name:'DEV TOOLBOX'})).toBeVisible();};
const confirm=async(page:Page)=>{await expect(page.getByRole('group',{name:'操作預覽'})).toBeVisible();await page.getByRole('button',{name:'確認套用',exact:true}).click();await expect(page.getByRole('group',{name:'操作預覽'})).toHaveCount(0);};
test('dev toolbox mobile sidebar preview, cancel, snapshots, isolation, pause and reload',async({page})=>{
 await page.setViewportSize({width:390,height:693});await page.goto('/');const formal=JSON.stringify(newGame(undefined,321));await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:formalKey,v:formal});await page.reload();
 await expect(page.getByRole('button',{name:'建立新測試存檔'})).toHaveCount(0);
 await page.goto('/?dev=1');await page.getByRole('button',{name:'複製正式存檔進行測試'}).click();await open(page);
 await page.getByRole('button',{name:'資金歸零',exact:true}).click();
 await expect(page.getByRole('group',{name:'操作預覽'})).toContainText('300 → 0');
 await page.getByRole('button',{name:'取消',exact:true}).click();expect((await testState(page)).current.run.money).toBe(300);
 await page.getByRole('button',{name:'資金歸零',exact:true}).click();await confirm(page);expect((await testState(page)).current.run.money).toBe(0);
 await page.getByRole('tab',{name:'復原'}).click();await page.getByRole('button',{name:'復原上一次操作'}).click();await confirm(page);expect((await testState(page)).current.run.money).toBe(300);
 await page.getByRole('tab',{name:'防禦'}).click();const content=page.locator('.dev-content');expect(await content.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);await content.evaluate(el=>el.scrollTop=el.scrollHeight);expect(await content.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
 await page.getByRole('tab',{name:'逆境'}).click();await page.getByRole('button',{name:'破產邊緣 預覽'}).click();await confirm(page);expect((await testState(page)).current.run.economy.history).toHaveLength(6);
 await page.getByRole('tab',{name:'基本'}).click();await page.getByRole('button',{name:'夜晚',exact:true}).click();await confirm(page);
 const elapsed=(await testState(page)).current.run.nightCombat.elapsed;await page.waitForTimeout(500);expect((await testState(page)).current.run.nightCombat.elapsed).toBe(elapsed);
 await page.getByRole('button',{name:'關閉工具箱'}).click();await expect.poll(async()=>(await testState(page)).current.run.nightCombat.elapsed).toBeGreaterThan(elapsed);
 await open(page);await page.getByRole('tab',{name:'復原'}).click();await page.getByRole('button',{name:'還原本次測試開始前狀態'}).click();await confirm(page);
 expect((await testState(page)).current.run).toMatchObject({day:1,money:300,devTest:true});
 expect(await page.evaluate(k=>localStorage.getItem(k),formalKey)).toBe(formal);
 await page.reload();await page.getByRole('button',{name:'繼續測試存檔'}).click();await open(page);await page.getByRole('tab',{name:'復原'}).click();await page.getByRole('button',{name:'返回正式主選單'}).click();
 expect(await page.evaluate(k=>localStorage.getItem(k),formalKey)).toBe(formal);await expect(page.getByRole('button',{name:'繼續遊戲'})).toBeVisible();
});
