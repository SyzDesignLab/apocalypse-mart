import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const btn=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function recordStages(page:Page){
 await page.evaluate(()=>{
  const frames:{stage:string;customer:boolean;budget:boolean;dawn:boolean;dock:boolean;at:number;duration:string;shadeDuration:string}[]=[];
  const observe=()=>{const overlay=document.querySelector('[data-testid=terminal-overlay]'),stage=overlay?.getAttribute('data-stage')??'closed';if(frames.at(-1)?.stage===stage)return;const at=performance.now();const animated=stage==='lift'||stage==='lower'?overlay?.querySelector('.terminal-frame'):stage==='boot'||stage==='dark'?overlay?.querySelector('.terminal-desktop'):stage==='desktop'?overlay?.querySelector('.terminal-app.auto-launch svg'):null;const duration=animated?getComputedStyle(animated).animationDuration:'';const shadeDuration=overlay&&(stage==='lift'||stage==='lower')?getComputedStyle(overlay,'::before').animationDuration:'';frames.push({stage,at,duration,shadeDuration,customer:!!document.querySelector('.customer-portrait'),budget:!!document.querySelector('[data-testid=cart-total]'),dawn:!!document.querySelector('.dawn-landscape'),dock:!!document.querySelector('[data-terminal-dock]')});};
  const observer=new MutationObserver(observe);observer.observe(document.body,{subtree:true,attributes:true,childList:true,attributeFilter:['data-stage']});observe();Object.assign(document,{terminalStages:frames,terminalObserver:observer});
 });
}
async function stages(page:Page){return page.evaluate(()=>{const d=document as Document&{terminalStages:{stage:string;customer:boolean;budget:boolean;dawn:boolean;dock:boolean;at:number;duration:string;shadeDuration:string}[];terminalObserver:MutationObserver};d.terminalObserver.disconnect();return d.terminalStages;});}
test('apocalypse terminal morning auto-launch and receipt preserve phase and reveal customer only after docking',async({page})=>{
 await page.goto('/');await recordStages(page);await btn(page,'開始新遊戲').click();const shop=page.getByRole('region',{name:'清晨採購'});await expect(shop).toBeVisible();await expect(page.getByTestId('terminal-overlay')).toHaveAttribute('data-stage','shop');
 await expect(page.getByTestId('morning-customer-scene')).toBeVisible();await expect(page.locator('.customer-portrait')).toHaveCount(0);await expect(page.getByTestId('cart-total')).toHaveCount(0);
 await expect(page.getByTestId('morning-store')).toHaveAttribute('inert','');expect((await save(page)).run.phase).toBe('morning');
 await btn(page,'瓶裝水 加入1件').click();await btn(page,'確認訂購').click();const receipt=page.getByRole('dialog',{name:'進貨清單'});await expect(receipt).toHaveClass(/unboxing/);await receipt.getByRole('button',{name:'略過動畫'}).click();const paid=await save(page);expect(paid.run.inventory.items[0].quantity).toBe(1);
 await receipt.getByRole('button',{name:'繼續購物'}).click();await expect(shop).toBeVisible();expect(await save(page)).toEqual(paid);
 await btn(page,'瓶裝水 加入1件').click();await btn(page,'確認訂購').click();await receipt.getByRole('button',{name:'略過動畫'}).click();await receipt.getByRole('button',{name:'開始營業'}).click();
 await expect(page.locator('.customer-portrait')).toBeVisible();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);
 const result=await stages(page);expect(result.map(x=>x.stage)).toEqual(['closed','lift','boot','desktop','shop','return-desktop','dark','lower','closed']);
 // Verify the actual CSS durations and that the state machine does not cut them short.
 for(const [i,ms] of [[1,400],[2,250],[3,350]] as const){expect(parseFloat(result[i].duration)*1000).toBeCloseTo(ms,3);expect(result[i+1].at-result[i].at).toBeGreaterThanOrEqual(ms-35);}
 expect(parseFloat(result[1].shadeDuration)*1000).toBeCloseTo(400,3);
 expect(parseFloat(result[6].duration)*1000).toBeCloseTo(180,3);expect(parseFloat(result[7].duration)*1000).toBeCloseTo(320,3);expect(parseFloat(result[7].shadeDuration)*1000).toBeCloseTo(320,3);
 for(const x of result.slice(1,-1)){expect(x.customer).toBe(false);expect(x.budget).toBe(false);expect(x.dawn).toBe(true);expect(x.dock).toBe(true);}expect(result.at(-1)).toMatchObject({customer:true,budget:true,dawn:false,dock:true});
 const after=await save(page);expect(after.run.phase).toBe('day');expect(after.run.inventory.items[0].quantity).toBe(2);expect(after.run.trading.index).toBe(0);expect(after.run.trading.receipts).toHaveLength(0);
});
test('apocalypse terminal manual offline app preserves reserved goods and closes to desk at mobile widths',async({page})=>{
 await page.goto('/');await btn(page,'開始新遊戲').click();await btn(page,'瓶裝水 加入1件').click();await btn(page,'確認訂購').click();const receipt=page.getByRole('dialog',{name:'進貨清單'});await receipt.getByRole('button',{name:'略過動畫'}).click();await receipt.getByRole('button',{name:'開始營業',exact:true}).click();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);await expect(page.locator('.customer-portrait')).toBeVisible();await page.getByTestId('shelf-water').click();const before=await save(page);
 const dock=page.getByTestId('terminal-dock'),jar=page.getByTestId('tip-jar');
 for(const width of [390,320]){await page.setViewportSize({width,height:844});
 await expect.poll(async()=>{const b=await page.getByTestId('game-viewport').boundingBox();return b?Math.abs(b.width-width):Infinity;}).toBeLessThan(.1);
 // Read both fixtures in the same browser evaluation after the scale update.
 const a=await jar.evaluate(el=>{const dock=el.parentElement!.querySelector('[data-terminal-dock]')??document.querySelector('[data-terminal-dock]')!;const j=el.getBoundingClientRect(),d=dock.getBoundingClientRect();return {jarLeft:j.left,dockRight:d.right,baseline:Math.abs(j.bottom-d.bottom)};});
 expect(a.jarLeft).toBeGreaterThan(a.dockRight);expect(a.baseline).toBeLessThan(3);
 await recordStages(page);await dock.click();await expect(page.getByTestId('terminal-overlay')).toHaveAttribute('data-stage','desktop');await expect(page.getByTestId('terminal-frame')).toBeFocused();await btn(page,'LAST MART').click();
 const offline=page.getByTestId('terminal-offline');await expect(offline).toContainText('LAST MART 離線中');await expect(offline).toContainText('營業時間：4:00am~7:00am');await expect(page.getByRole('region',{name:'清晨採購'})).toHaveCount(0);await expect(page.getByRole('button',{name:'確認訂購'})).toHaveCount(0);
 await expect(page.getByTestId('day-screen')).toHaveAttribute('inert','');const box=(await page.getByTestId('terminal-frame').boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width+1);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(845);
 await btn(page,'關閉 LAST MART').click();await expect(page.getByTestId('terminal-desktop')).toBeVisible();await btn(page,'關閉末日終端').click();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);await expect(page.getByTestId('counter-item-0')).toBeVisible();await expect(dock).toBeFocused();expect(await save(page)).toEqual(before);const manual=await stages(page);expect(manual.map(x=>x.stage)).toEqual(['closed','lift','boot','desktop','offline','desktop','dark','lower','closed']);expect(parseFloat(manual[1].duration)*1000).toBeCloseTo(300,3);expect(parseFloat(manual[2].duration)*1000).toBeCloseTo(180,3);expect(parseFloat(manual[1].shadeDuration)*1000).toBeCloseTo(300,3);}
});
test('apocalypse terminal reduced motion resumes morning after radio and cancellation does not advance',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});const game=newGame(undefined,42);const next=advanceRun({...game.run,phase:'midnight',trading:{...game.run.trading,closed:true,cart:[]}});expect(next.day).toBe(2);const fixture={...game,run:{...next,radioPending:true as const}};
 await page.goto('/');await page.evaluate(({key,fixture})=>localStorage.setItem(key,JSON.stringify(fixture)),{key,fixture});await page.reload();await btn(page,'繼續遊戲').click();await expect(page.getByTestId('market-radio')).toBeVisible();await expect(page.getByTestId('terminal-overlay')).toHaveCount(0);await btn(page,'開始新的一天').click();await expect(page.getByRole('region',{name:'清晨採購'})).toBeVisible();
 await btn(page,'瓶裝水 加入1件').click();const before=await save(page);page.once('dialog',d=>d.dismiss());await btn(page,'開始營業').click();expect(await save(page)).toEqual(before);await expect(page.getByTestId('terminal-overlay')).toHaveAttribute('data-stage','shop');
 await page.reload();await btn(page,'繼續遊戲').click();await expect(page.getByRole('region',{name:'清晨採購'})).toBeVisible();expect(await save(page)).toEqual(before);page.once('dialog',d=>d.accept());await btn(page,'開始營業').click();await expect(page.locator('.customer-portrait')).toBeVisible();expect((await save(page)).run.phase).toBe('day');
});
