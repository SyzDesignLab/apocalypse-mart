import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {finishDefense,restorationCost} from '../../src/domain/battleResult';
import {build} from '../../src/domain/construction';
import {gateRestoredHp,yardSlots,upgradePrice} from '../../src/config/construction';
import {dailyStatement} from '../../src/domain/economy';
import {finishRadio} from './radioHelpers';
import {validNightCombat} from '../../src/domain/nightCombat';
import {constructionOf} from '../../src/domain/construction';
import {defenseCatalog,deploymentCatalog,model2DefenseCatalog} from '../../src/data/defense';
import {actDefense,tickDefense,toggleDefensePause} from '../../src/domain/defenseSession';
import {defenseStats} from '../../src/domain/defense';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page,legacy=false){
 const g=newGame(undefined,42);const run={...g.run,phase:'dusk' as const,money:1000,trading:{...g.run.trading,closed:true},...(legacy?{defense:{purchased:20,sold:0,units:[{slot:3,type:'prototype-guard',level:1,hp:80,paidCost:20}]}}:{})};
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:{...g,run}});await page.reload();await button(page,'繼續遊戲').click();
}
async function geometry(page:Page,n:number){
 const grid=page.getByRole('group',{name:'設備格位'}); // grid uses aria-label; query real slot buttons instead of a presentation screenshot.
 void grid;
 const cells=page.getByTestId('deployment-scene').locator('[data-defense-slot]');await expect(cells).toHaveCount(n);
 const r=await cells.evaluateAll(es=>es.map(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};}));
 for(let i=0;i<r.length;i++){const q=r[i]!;expect(Math.abs(q.w-q.h)).toBeLessThanOrEqual(1);expect(Math.abs(q.w-r[0]!.w)).toBeLessThanOrEqual(1);if(i%6){expect(Math.abs(q.y-r[i-1]!.y)).toBeLessThanOrEqual(1);expect(q.x).toBeGreaterThan(r[i-1]!.x);}else if(i){expect(q.y).toBeGreaterThan(r[i-6]!.y);expect(Math.abs(q.x-r[0]!.x)).toBeLessThanOrEqual(1);}}
 return r;
}
test('deployment scene six columns and five choices, upgrades preserve existing equipment',async({page})=>{
 await page.setViewportSize({width:390,height:844});await start(page);
 const scene=page.getByTestId('deployment-scene');await expect(scene).toBeVisible();await expect(page.getByTestId('deployment-money')).toHaveText('物資券 1000');await expect(page.getByRole('region',{name:'財務結算'})).toHaveCount(0);await expect(page.getByRole('region',{name:'商店與土地建設'})).toHaveCount(0);await expect(page.getByRole('button',{name:'測試：進入夜晚'})).toHaveCount(0);
 const palette=scene.locator('.defense-palette button');await expect(palette).toHaveCount(5);await expect(palette.locator('strong')).toHaveText(['機槍塔','迫擊砲塔','電擊塔','升級大門','擴建前院']);await expect(palette.locator('.deployment-price')).toHaveText(['物資券 35','物資券 60','物資券 20','物資券 120','物資券 150']);// Search within the palette container, not within the already matched buttons.
 const paletteContainer=scene.locator('.defense-palette');
 const gateLauncher=paletteContainer.getByRole('button',{name:'開啟大門升級',exact:true});
 const yardLauncher=paletteContainer.getByRole('button',{name:'開啟前院擴建',exact:true});
 await expect(gateLauncher).toHaveCount(1);await expect(yardLauncher).toHaveCount(1);
 await expect(gateLauncher).toHaveAccessibleDescription('物資券 120');await expect(yardLauncher).toHaveAccessibleDescription('物資券 150');
 const initial=await geometry(page,12);const before=await save(page);
 for(const [i,type] of ['prototype-turret','mortar-tower','shock-tower'].entries()){await page.getByTestId('defense-select-'+type).click();await page.getByTestId('defense-slot-'+(i+1)).click();}
 await button(page,'確認購買防禦設備').click();const bought=await save(page);
 expect(bought.run.money).toBe(before.run.money-deploymentCatalog.reduce((s,d)=>s+d.price,0));expect(bought.run.defense.units.map((u:{type:string})=>u.type)).toEqual(deploymentCatalog.map(d=>d.type));
 const after=await geometry(page,12);for(const [i,r] of initial.entries()){expect(Math.abs(after[i]!.x-r.x)).toBeLessThanOrEqual(1);expect(Math.abs(after[i]!.y-r.y)).toBeLessThanOrEqual(1);}
 await page.getByTestId('deployment-yard').click();await page.getByRole('dialog',{name:'擴建前院'}).getByRole('button',{name:'升級前院 物資券 150',exact:true}).click();await button(page,'關閉').click();const expanded=await geometry(page,18);for(const [i,r] of after.entries()){expect(Math.abs(expanded[i]!.x-r.x)).toBeLessThanOrEqual(1);expect(Math.abs(expanded[i]!.y-r.y)).toBeLessThanOrEqual(1);}
 await page.getByTestId('deployment-yard').click();await page.getByRole('dialog',{name:'擴建前院'}).getByRole('button',{name:'升級前院 物資券 250',exact:true}).click();await button(page,'關閉').click();await geometry(page,24);
 await page.getByTestId('deployment-gate').click();await page.getByRole('dialog',{name:'升級大門'}).getByRole('button',{name:'升級大門 物資券 120',exact:true}).click();await expect(page.getByTestId('gate-hp')).toHaveText('耐久 160 / 160');await expect(page.getByRole('dialog',{name:'升級大門'}).getByRole('button',{name:/維修大門/})).toHaveCount(0);await button(page,'關閉').click();await expect(scene.getByTestId('deployment-yard').locator('.deployment-level')).toHaveText('Lv.3');const upgraded=await save(page);
 expect(upgraded.run.defense.units).toEqual(bought.run.defense.units);expect(upgraded.run.construction).toMatchObject({yardLevel:3,gateLevel:2,upgrades:520});
 await page.reload();await button(page,'繼續遊戲').click();await geometry(page,24);expect(await save(page)).toEqual(upgraded);
 await page.setViewportSize({width:320,height:568});await geometry(page,24);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await scene.locator('.deployment-gate').scrollIntoViewIfNeeded();const sceneRect=(await scene.boundingBox())!,paletteRect=(await scene.locator('.defense-palette').boundingBox())!,gateRect=(await scene.locator('.deployment-gate').boundingBox())!;expect(paletteRect.y).toBeGreaterThanOrEqual(gateRect.y+gateRect.height-1);expect(paletteRect.y+paletteRect.height).toBeLessThanOrEqual(sceneRect.y+sceneRect.height+1);
});
test('deployment scene legacy guard remains saved but cannot be newly purchased',async({page})=>{
 await start(page,true);const before=await save(page);await expect(page.getByTestId('defense-select-prototype-guard')).toHaveCount(0);await expect(page.getByTestId('defense-slot-3')).toContainText('舊式防護裝置');expect(await save(page)).toEqual(before);
 await page.getByTestId('defense-slot-3').click();await button(page,'關閉設備詳情').click();expect(await save(page)).toEqual(before);
 await page.getByTestId('defense-slot-3').click();await button(page,'出售設備・20 物資券').click();await button(page,'確認移除').click();const sold=await save(page);expect(sold.run.money).toBe(before.run.money+20);expect(sold.run.defense.units).toEqual([]);
});
test('deployment scene retired catalog and provisional purchase costs use existing ledger',()=>{
 const g=newGame(undefined,42);const run={...g.run,phase:'dusk' as const};const retired=actDefense(run,{kind:'purchase',orders:[{type:'prototype-guard',slot:1}]});expect(retired.run).toBe(run);expect(retired.reason).toBe('設備不存在');
 const next=actDefense(run,{kind:'purchase',orders:deploymentCatalog.map((d,i)=>({type:d.type,slot:i+1}))}).run;
 expect(next.money).toBe(run.money-deploymentCatalog.reduce((s,d)=>s+d.price,0));expect(next.defense?.units).toHaveLength(3);expect(constructionOf(next)).toEqual(constructionOf(run));expect(defenseCatalog.find(d=>d.type==='prototype-guard')).toBeDefined();
});

test('deployment scene reference HUD, selected details and completion preserve unpaid cart',async({page})=>{
 await page.setViewportSize({width:390,height:844});await start(page);const scene=page.getByTestId('deployment-scene'),before=await save(page);
 await expect(scene.getByTestId('deployment-hud')).toContainText('DAY 1');await expect(scene.getByTestId('deployment-hud')).toContainText('05:00 PM');
 await expect(scene.getByTestId('deployment-store-hp')).toHaveCount(0);await expect(scene.getByTestId('deployment-gate-hp')).toHaveText('大門耐久 100/100');await expect(scene.getByTestId('deployment-hud').getByTestId('deployment-threat')).toHaveText('今晚威脅：尚未評估');
 const street=scene.getByTestId('deployment-street'),gate=scene.locator('.deployment-gate');const road=(await street.boundingBox())!,gateBox=(await gate.boundingBox())!,hp=(await scene.getByTestId('deployment-gate-hp').boundingBox())!;expect(road.y).toBeGreaterThanOrEqual(gateBox.y+gateBox.height-3);expect(road.height).toBeGreaterThanOrEqual(68);expect(hp.y).toBeGreaterThanOrEqual(road.y+road.height-1);await expect(scene.getByTestId('deployment-yard').locator('.deployment-level')).toHaveText('Lv.1');
 const original=(await scene.locator('.defense-palette').boundingBox())!;const board=(await scene.locator('.defense-grid').boundingBox())!;
 expect(board.width/(await scene.boundingBox())!.width).toBeGreaterThan(.9);
 for(const type of ['prototype-turret','mortar-tower','shock-tower']){
  await scene.getByTestId('defense-select-'+type).click();const details=scene.getByTestId('deployment-details'),s=deploymentCatalog.find(x=>x.type===type)!;
  await expect(details).toContainText(s.name+' Lv.1');await expect(details).toContainText('傷害 '+s.stats[0]!.damage);await expect(details).toContainText('射程 '+(type==='prototype-turret'?'全地圖':s.stats[0]!.range+' 格'));await expect(details).toContainText('耐久 '+s.maxHp[0]);await expect(details).toContainText('物資券 '+s.price);await expect(details).toContainText('攻擊間隔 '+(s.stats[0]!.intervalMs/1000).toFixed(1)+' 秒');
  expect((await details.boundingBox())!.y).toBeLessThan((await scene.getByTestId('defense-cart-total').boundingBox())!.y);
 }
 await expect(scene.getByTestId('deployment-details')).toContainText('移動緩速 25%');
 expect(Math.abs((await scene.locator('.defense-palette').boundingBox())!.y-original.y)).toBeLessThanOrEqual(1);
 await scene.getByTestId('defense-slot-1').click();await button(page,'部署完成').click();await expect(scene.getByTestId('defense-notice')).toContainText('請先確認購買或取消選取設備');expect(await save(page)).toEqual(before);await expect(scene.getByTestId('defense-slot-1')).toContainText('待購買');
 await button(page,'確認購買防禦設備').click();await expect(scene.getByTestId('deployment-details')).toHaveCount(0);await expect(scene.getByTestId('deployment-money')).toHaveText('物資券 980');
 await scene.getByTestId('defense-slot-1').click();const range=scene.getByTestId('deployment-range');await expect(range).toHaveCount(1);await expect(range.locator('circle')).toHaveAttribute('r','2');await expect(range).toHaveAttribute('data-slot','1');await button(page,'關閉設備詳情').click();await expect(range).toHaveCount(0);
 const bought=await save(page);await button(page,'部署完成').click();await button(page,'繼續部署').click();expect(await save(page)).toEqual(bought);
 await button(page,'設定').click();await expect(page.getByRole('dialog',{name:'部署設定'}).getByRole('button',{name:'測試：進入夜晚'})).toHaveCount(0);await expect(page.getByRole('dialog',{name:'部署設定'}).getByRole('button',{name:'商店耐久維修'})).toHaveCount(0);await button(page,'關閉設定').click();
 await button(page,'部署完成').click();await button(page,'確認完成').click();expect((await save(page)).run.phase).toBe('night');expect((await save(page)).run.money).toBe(bought.run.money);expect((await save(page)).run.defense).toEqual(bought.run.defense);
});

test('deployment scene all seven yard levels cost increasingly more and do not remove equipment',()=>{
 let run={...newGame(undefined,42).run,money:5000,phase:'dusk' as const};
 run=actDefense(run,{kind:'purchase',orders:[{type:'prototype-turret',slot:12}]}).run as typeof run;
 const board=run.defense;expect(yardSlots(constructionOf(run).yardLevel)).toBe(12);
 const prices=[150,250,400,650,1000,1600];
 for(let i=0;i<prices.length;i++){
  const before=run;expect(upgradePrice('yard',i+1)).toBe(prices[i]);
  const poor={...before,money:prices[i]!-1};expect(build(poor,{kind:'upgrade',target:'yard'}).run).toBe(poor);
  run=build(before,{kind:'upgrade',target:'yard'}).run as typeof run;
  expect(run.money).toBe(before.money-prices[i]!);expect(constructionOf(run).yardLevel).toBe(i+2);expect(yardSlots(i+2)).toBe((i+3)*6);expect(run.defense).toEqual(board);
 }
 expect(constructionOf(run).upgrades).toBe(4050);expect(build(run,{kind:'upgrade',target:'yard'}).run).toBe(run);expect(upgradePrice('yard',7)).toBeUndefined();
});
test('deployment scene breach cost rounding, no debt, 80 percent gate and outcome idempotence',()=>{
 const initial=newGame(undefined,42).run;
 for(const cash of [-100,0,1,2,10,100,657,1000,Number.MAX_SAFE_INTEGER]){
  const exact=cash>0?Number(BigInt(cash)*2n/3n):0;
  expect(restorationCost(cash)).toBe(exact);
  for(const gateLevel of [1,2,3]){
   const night:Run={...initial,phase:'night',money:cash,trading:{...initial.trading,closed:true},construction:{...constructionOf(initial),gateLevel,gateHp:0}};
   const breached=finishDefense(night,'breached');
   expect(breached.money).toBe(cash-exact);expect(breached.phase).toBe('midnight');expect(breached.finished).toBe(false);expect(constructionOf(breached).gateHp).toBe(gateRestoredHp(gateLevel));expect(constructionOf(breached).repairs).toBe(0);expect(breached.inventory).toBe(night.inventory);expect(finishDefense(breached,'breached')).toBe(breached);
   const statement=dailyStatement(breached);expect(statement).toMatchObject({defenseResult:0,storeRestoration:exact,openingCash:cash,closingCash:cash-exact,cashChange:exact===0?0:-exact});
   const confirmed=advanceRun(breached);expect(confirmed.money).toBe(breached.money);expect(confirmed.battleResult?.pending).toBeUndefined();
   const next=advanceRun(confirmed);expect(next.day).toBe(2);expect(next.money).toBe(breached.money);expect(next.battleResult).toBeUndefined();expect(next.economy.history).toEqual([statement]);expect(next.finished).toBe(false);
   const defended=finishDefense(night,'defended');expect(defended.money).toBe(cash);expect(constructionOf(defended).gateHp).toBe(0);expect(dailyStatement(defended).defenseResult).toBe(1);expect(dailyStatement(defended).storeRestoration).toBeUndefined();
   const paused={...night,defensePaused:true as const};expect(finishDefense(paused,'breached')).toBe(paused);expect(advanceRun(night).battleResult).toBeUndefined();
  }
 }
});
test('deployment scene V11 legacy yard migration keeps all slots and never reapplies upgrade',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const game=newGame(undefined,42);
 for(const oldLevel of [1,2,3]){
  const slot=(oldLevel+5)*6;
  const old={...game,version:11,run:{...game.run,phase:'dusk',money:657,trading:{...game.run.trading,closed:true},construction:{yardLevel:oldLevel,gateLevel:2,gateHp:40,storeHp:0,upgrades:150,repairs:3},defense:{purchased:35,sold:0,units:[{slot,type:'prototype-turret',level:1,hp:100,paidCost:35}]}}};
  await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await page.reload();await button(page,'繼續遊戲').click();const migrated=await save(page);
  expect(migrated.version).toBe(12);expect(migrated.run.money).toBe(657);expect(migrated.run.inventory).toEqual(old.run.inventory);expect(migrated.run.defense).toEqual(old.run.defense);expect(migrated.run.construction).toEqual({yardLevel:oldLevel+4,gateLevel:2,gateHp:40,upgrades:150,repairs:3});
  await geometry(page,slot);await expect(page.getByTestId('defense-slot-'+slot)).toContainText('機槍塔');
  await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(migrated);
  if(oldLevel===3){await expect(page.getByTestId('deployment-yard').locator('.deployment-price')).toHaveText('已滿級');await page.getByTestId('deployment-street').scrollIntoViewIfNeeded();const road=(await page.getByTestId('deployment-street').boundingBox())!,gate=(await page.locator('.deployment-gate').boundingBox())!;expect(road.y).toBeGreaterThanOrEqual(gate.y+gate.height-3);expect(road.height).toBeGreaterThanOrEqual(68);}
 }
 const empty={...game,version:11,run:{...game.run,phase:'dusk',trading:{...game.run.trading,closed:true}}};
 await page.evaluate(({key,empty})=>localStorage.setItem(key,JSON.stringify(empty)),{key,empty});await page.reload();await button(page,'繼續遊戲').click();await geometry(page,36);expect((await save(page)).run.construction.yardLevel).toBe(5);
});
// Run the real engine up to the last tick before the store is breached.
function naturalBreachCheckpoint(initial:Run):Run{
 const started=advanceRun({...initial,phase:'dusk',money:657,trading:{...initial.trading,closed:true},
  construction:{yardLevel:3,gateLevel:2,gateHp:20,upgrades:0,repairs:0},
  // A retired non-shooting device is still a legitimate saved asset.
  defense:{purchased:0,sold:0,units:[{slot:24,type:'prototype-guard',level:1,hp:80,paidCost:20}]}});
 const {gateRules:_gateRules,enhancements:_enhancements,stats,...night}=started.nightCombat!;
 const {gateDamage:_gateDamage,...legacyStats}=stats;
 let run:Run={...started,nightCombat:{...night,stats:legacyStats}};
 for(let i=0;i<900&&run.phase==='night';i++){
  const next=tickDefense(run);
  if(next.battleResult?.outcome==='breached'){
   const gate=constructionOf(run),combat=run.nightCombat!;
   expect(gate.gateHp).toBe(0);expect(combat.enemies.some(e=>e.breachSince!==null&&e.x===3&&e.y===0)).toBe(true);
   expect(validNightCombat(combat,run.day,gate.yardLevel)).toBe(true);
   return toggleDefensePause(run);
  }
  run=next;
 }
 throw new Error('live DEV-16 engine did not generate the expected pre-breach checkpoint');
}
test('deployment scene real DEV-16 breach checkpoint is valid and deducts exactly once',()=>{
 const game=newGame({encyclopedia:['old'],blueprints:['old'],story:[],unlocks:[]},42);
 const paused=naturalBreachCheckpoint(game.run);
 const restored=JSON.parse(JSON.stringify(paused)) as Run;
 expect(validNightCombat(restored.nightCombat,restored.day,constructionOf(restored).yardLevel)).toBe(true);
 expect(tickDefense(restored)).toBe(restored);
 const breached=tickDefense(toggleDefensePause(restored));
 expect(breached.battleResult).toMatchObject({outcome:'breached',beforeCash:657,repairCost:438,endGateHp:0});
 expect(breached.money).toBe(219);expect(constructionOf(breached).gateHp).toBe(128);expect(finishDefense(breached,'breached')).toBe(breached);
});

test('deployment scene actual breach survives refresh and daily ledger without duplicate charge',async({page})=>{
 const game=newGame({encyclopedia:['old'],blueprints:['old'],story:[],unlocks:[]},42);
 const run=naturalBreachCheckpoint(game.run);
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:{...game,run}});await page.reload();await button(page,'繼續遊戲').click();
 const before=await save(page);await expect(button(page,'繼續夜晚')).toBeVisible();await expect(button(page,'測試：模擬商店遭攻陷')).toHaveCount(0);await page.waitForTimeout(300);expect(await save(page)).toEqual(before);
 await button(page,'繼續夜晚').click();const result=page.getByTestId('battle-result');await expect(result).toBeVisible();
 await expect(result.getByTestId('battle-before')).toHaveText('物資券 657');await expect(result.getByTestId('battle-restoration')).toHaveText('物資券 -438');await expect(result.getByTestId('battle-after')).toHaveText('物資券 219');await expect(result.getByTestId('battle-recovered')).toContainText('128 / 160');
 const breached=await save(page);expect(breached.run.finished).toBe(false);expect(breached.run.defense).toEqual(before.run.defense);expect(breached.run.inventory).toEqual(before.run.inventory);expect(breached.permanent).toEqual(before.permanent);
 await page.reload();await button(page,'繼續遊戲').click();await expect(result).toBeVisible();expect(await save(page)).toEqual(breached);
 await button(page,'查看完整戰報').click();await expect(result.getByRole('heading',{name:'防禦失敗'})).toBeVisible();await button(page,'進入每日結算').click();await button(page,'查看完整財務').click();await expect(page.getByTestId('daily-defense-result')).toHaveText('夜間防禦：失敗');await expect(page.getByRole('region',{name:'財務結算'})).toContainText('店面修繕費');
 const confirmed=await save(page);expect(confirmed.run.money).toBe(219);await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(confirmed);
 await button(page,'開啟新的一天').click();await finishRadio(page);const next=await save(page);expect(next.run.day).toBe(2);expect(next.run.money).toBe(219);expect(next.run.battleResult).toBeUndefined();expect(next.run.construction.gateHp).toBe(128);expect(next.run.economy.history[0]).toMatchObject({defenseResult:0,storeRestoration:438,openingCash:657,closingCash:219,cashChange:-438,profit:-438});expect(next.run.defense.units).toEqual(before.run.defense.units);expect(next.permanent).toEqual(before.permanent);
 await page.reload();await button(page,'繼續遊戲').click();expect(await save(page)).toEqual(next);
});

test('deployment scene approved level one stats, global range and control metadata',()=>{
 const stats=(type:string,enhancement?:string)=>defenseStats({type,slot:1,level:1,hp:100,paidCost:35,...(enhancement?{enhancement}:{})},defenseCatalog);
 expect(stats('prototype-turret')).toMatchObject({damage:2,intervalMs:400,globalRange:true,targetMode:'single'});
 expect(stats('prototype-turret','range')).toMatchObject({globalRange:true,range:2});
 expect(stats('mortar-tower')).toMatchObject({damage:25,intervalMs:3000,range:3,targetMode:'area',blastRadius:1.2});
 expect(stats('shock-tower')).toMatchObject({damage:3,intervalMs:1500,range:2,targetMode:'small-area',slowPercent:25,attackSlowPercent:20,controlDurationMs:2000});
 expect(stats('shock-tower')?.blastRadius).toBeUndefined();
 expect(deploymentCatalog.map(s=>s.price)).toEqual([35,60,20]);
 expect([0,2,3].map(i=>model2DefenseCatalog[i]!.stats[0]!.intervalMs)).toEqual([200,2200,1200]);
});
test('deployment scene range preview, drag and nonmodal sale preserve actual geometry and money',async({page})=>{
 await page.setViewportSize({width:390,height:844});await start(page);
 const scene=page.getByTestId('deployment-scene'),range=scene.getByTestId('deployment-range'),info=scene.getByTestId('equipment-info');
 const cell=(n:number)=>scene.getByTestId('defense-slot-'+n);
 const before=await save(page);
 await scene.getByTestId('defense-select-prototype-turret').click();await cell(1).click();
 await expect(range).toHaveAttribute('data-mode','global');await expect(range.locator('rect')).toHaveCount(1);
 const bounds=(await range.boundingBox())!,street=(await scene.getByTestId('deployment-street').boundingBox())!;expect(bounds.y+bounds.height).toBeGreaterThanOrEqual(street.y+street.height-1);
 expect(await save(page)).toEqual(before);
 await button(page,'取消選取設備').click();await expect(range).toHaveCount(0);
 await scene.getByTestId('defense-select-mortar-tower').click();await cell(12).click();await expect(range).toHaveAttribute('data-radius','3');await expect(range.locator('circle')).toHaveAttribute('r','3');
 await scene.getByTestId('defense-select-shock-tower').click();await cell(11).click();await expect(range).toHaveAttribute('data-radius','2');await expect(range).toHaveAttribute('data-slot','11');
 const overlaps=await range.evaluate(el=>{const svg=el as unknown as SVGSVGElement,c=svg.querySelector('circle')!,road=svg.parentElement!.querySelector('[data-testid="deployment-street"]')!.getBoundingClientRect(),m=svg.getScreenCTM()!;return {bottom:(Number(c.getAttribute('cy'))+Number(c.getAttribute('r')))*m.d+m.f,road:road.top};});expect(overlaps.bottom).toBeGreaterThan(overlaps.road);
 expect(await save(page)).toEqual(before);
 await button(page,'確認購買防禦設備').click();await expect(range).toHaveCount(0);
 const purchased=await save(page);expect(purchased.run.money).toBe(920);
 await cell(11).click();await expect(info).toBeVisible();await expect(info).toContainText('移動緩速 25%');await expect(info).toContainText('攻速降低 20%');await expect(info).toContainText('控制時間 2 秒');await expect(info).toContainText('下次特殊強化 Lv.2');await expect(range).toHaveAttribute('data-radius','2');
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 await button(page,'出售設備・20 物資券').click();await expect(range).toHaveCount(1);await button(page,'取消出售').click();await expect(info).toBeVisible();await expect(range).toHaveCount(1);expect(await save(page)).toEqual(purchased);
 await button(page,'關閉設備詳情').click();await expect(range).toHaveCount(0);
 await cell(11).scrollIntoViewIfNeeded();await cell(10).scrollIntoViewIfNeeded();
 const a=(await cell(11).boundingBox())!,b=(await cell(10).boundingBox())!,x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await expect(range).toHaveAttribute('data-radius','2');const oldCenter=Number(await range.locator('circle').getAttribute('cx'));
 await page.mouse.move(tx,ty,{steps:8});await expect(scene.getByTestId('deployment-range')).toHaveCount(1);
 await expect.poll(async()=>Math.abs(Number(await range.locator('circle').getAttribute('cx'))-oldCenter)).toBeGreaterThan(.8);
 await page.mouse.up();await expect(range).toHaveCount(0);await expect(cell(10)).toContainText('電擊塔');expect((await save(page)).run.money).toBe(purchased.run.money);
 await cell(10).click();await button(page,'出售設備・20 物資券').click();await button(page,'確認移除').click();await expect(info).toHaveCount(0);await expect(range).toHaveCount(0);expect((await save(page)).run.money).toBe(940);
});
test('deployment scene damaged gate wrench animates only below full and honors reduced motion',async({page})=>{
 const g=newGame(undefined,42),run={...g.run,phase:'dusk',money:1000,trading:{...g.run.trading,closed:true},construction:{...constructionOf(g.run),gateHp:80}};
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:{...g,run}});await page.reload();await button(page,'繼續遊戲').click();
 await page.emulateMedia({reducedMotion:'no-preference'});const wrench=page.getByTestId('gate-repair-wrench');
 await expect(wrench).toBeVisible();await expect(wrench).toHaveCSS('animation-name','gate-wrench-wiggle');await expect(wrench).toHaveCSS('animation-duration','2.8s');
 await page.emulateMedia({reducedMotion:'reduce'});await expect(wrench).toHaveCSS('animation-name','none');
 await page.getByTestId('deployment-gate-repair').click();await expect(page.getByRole('dialog',{name:'大門維修'})).toBeVisible();
 await page.getByRole('dialog',{name:'大門維修'}).getByRole('button',{name:/完整維修/}).click();await button(page,'關閉').click();
 await expect(wrench).toHaveCount(0);expect((await save(page)).run.money).toBe(960);
});
