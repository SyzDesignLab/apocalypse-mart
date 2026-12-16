import {test,expect,type Page} from '@playwright/test';
import {newGame} from '../../src/domain/session';
import {constructionOf} from '../../src/domain/construction';
import {defenseCatalog,deploymentCatalog} from '../../src/data/defense';
import {actDefense} from '../../src/domain/defenseSession';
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
 await page.getByTestId('defense-slot-3').click();await button(page,'取消').click();expect(await save(page)).toEqual(before);
 await page.getByTestId('defense-slot-3').click();await button(page,'確認移除').click();const sold=await save(page);expect(sold.run.money).toBe(before.run.money+10);expect(sold.run.defense.units).toEqual([]);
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
  await expect(details).toContainText(s.name+' Lv.1');await expect(details).toContainText('傷害 '+s.stats[0]!.damage);await expect(details).toContainText('射程 '+s.stats[0]!.range+' 格');await expect(details).toContainText('耐久 '+s.maxHp[0]);await expect(details).toContainText('物資券 '+s.price);await expect(details).toContainText('攻擊間隔 '+(s.stats[0]!.intervalMs/1000).toFixed(1)+' 秒');
  expect((await details.boundingBox())!.y).toBeLessThan((await scene.getByTestId('defense-cart-total').boundingBox())!.y);
 }
 await expect(scene.getByTestId('deployment-details')).toContainText('緩速 20%');
 expect(Math.abs((await scene.locator('.defense-palette').boundingBox())!.y-original.y)).toBeLessThanOrEqual(1);
 await scene.getByTestId('defense-slot-1').click();await button(page,'部署完成').click();await expect(scene.getByTestId('defense-notice')).toContainText('請先確認購買或取消選取設備');expect(await save(page)).toEqual(before);await expect(scene.getByTestId('defense-slot-1')).toContainText('待購買');
 await button(page,'確認購買防禦設備').click();await expect(scene.getByTestId('deployment-details')).toHaveCount(0);await expect(scene.getByTestId('deployment-money')).toHaveText('物資券 980');
 await scene.getByTestId('defense-slot-1').click();const range=scene.getByTestId('deployment-range');await expect(range).toHaveCount(1);await expect(range.locator('circle')).toHaveAttribute('r','2');await expect(range.locator('circle')).toHaveAttribute('cx','0.5');await button(page,'取消').click();await expect(range).toHaveCount(0);
 const bought=await save(page);await button(page,'部署完成').click();await button(page,'繼續部署').click();expect(await save(page)).toEqual(bought);
 await button(page,'設定').click();await expect(page.getByRole('dialog',{name:'部署設定'}).getByRole('button',{name:'測試：進入夜晚'})).toHaveCount(0);await expect(page.getByRole('dialog',{name:'部署設定'}).getByRole('button',{name:'商店耐久維修'})).toHaveCount(0);await button(page,'關閉').click();
 await button(page,'部署完成').click();await button(page,'確認完成').click();expect((await save(page)).run.phase).toBe('night');expect((await save(page)).run.money).toBe(bought.run.money);expect((await save(page)).run.defense).toEqual(bought.run.defense);
});
