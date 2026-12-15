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
 const scene=page.getByTestId('deployment-scene');await expect(scene).toBeVisible();await expect(page.getByTestId('money')).toHaveCount(0);await expect(page.getByRole('region',{name:'財務結算'})).toHaveCount(0);await expect(page.getByRole('region',{name:'商店與土地建設'})).toHaveCount(0);await expect(page.getByRole('button',{name:'測試：進入夜晚'})).toHaveCount(0);
 const palette=scene.locator('.defense-palette button');await expect(palette).toHaveCount(5);await expect(palette).toHaveText(['機槍塔','迫擊砲塔','電擊塔','升級大門','擴建前院']);
 const initial=await geometry(page,36);const before=await save(page);
 for(const [i,type] of ['prototype-turret','mortar-tower','shock-tower'].entries()){await page.getByTestId('defense-select-'+type).click();await page.getByTestId('defense-slot-'+(i+1)).click();}
 await button(page,'確認購買防禦設備').click();const bought=await save(page);
 expect(bought.run.money).toBe(before.run.money-deploymentCatalog.reduce((s,d)=>s+d.price,0));expect(bought.run.defense.units.map((u:{type:string})=>u.type)).toEqual(deploymentCatalog.map(d=>d.type));
 const after=await geometry(page,36);for(const [i,r] of initial.entries()){expect(Math.abs(after[i]!.x-r.x)).toBeLessThanOrEqual(1);expect(Math.abs(after[i]!.y-r.y)).toBeLessThanOrEqual(1);}
 await page.getByTestId('deployment-yard').click();await button(page,'升級前院 物資券 150').click();await button(page,'關閉').click();const expanded=await geometry(page,42);for(const [i,r] of after.entries()){expect(Math.abs(expanded[i]!.x-r.x)).toBeLessThanOrEqual(1);expect(Math.abs(expanded[i]!.y-r.y)).toBeLessThanOrEqual(1);}
 await page.getByTestId('deployment-yard').click();await button(page,'升級前院 物資券 250').click();await button(page,'關閉').click();await geometry(page,48);
 await page.getByTestId('deployment-gate').click();await button(page,'升級大門 物資券 120').click();await expect(page.getByTestId('gate-hp')).toHaveText('耐久 160 / 160');await button(page,'關閉').click();const upgraded=await save(page);
 expect(upgraded.run.defense.units).toEqual(bought.run.defense.units);expect(upgraded.run.construction).toMatchObject({yardLevel:3,gateLevel:2,upgrades:520});
 await page.reload();await button(page,'繼續遊戲').click();await geometry(page,48);expect(await save(page)).toEqual(upgraded);
 await page.setViewportSize({width:320,height:568});await geometry(page,48);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const sceneRect=(await scene.boundingBox())!,paletteRect=(await scene.locator('.defense-palette').boundingBox())!,gateRect=(await scene.locator('.deployment-gate').boundingBox())!;expect(paletteRect.y).toBeGreaterThanOrEqual(gateRect.y+gateRect.height-1);expect(paletteRect.y+paletteRect.height).toBeLessThanOrEqual(sceneRect.y+sceneRect.height+1);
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
