import {enterNight} from './phaseHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame} from '../../src/domain/session';
import {totals} from '../../src/domain/checkout';
import {survivorSummary} from '../../src/domain/survivorSummary';
import {deliver,waitCustomer,settings} from './counterHelpers';
import {confirmOrder} from './terminalHelpers';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){
 await page.goto('/');await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify(g)),{key,g:newGame(undefined,42)});await page.reload();await button(page,'繼續遊戲').click();
}
async function closeDay(page:Page){await settings(page);await button(page,'提前打烊').click();const dialog=page.getByRole('dialog',{name:'提前打烊確認'});await expect(dialog).toBeVisible();const before=await save(page);await dialog.getByRole('button',{name:'取消',exact:true}).click();expect(await save(page)).toEqual(before);await expect(page.getByRole('dialog',{name:'營業設定'})).toBeVisible();await button(page,'提前打烊').click();await dialog.getByRole('button',{name:'確認打烊',exact:true}).click();}
const geometrySelectors=[':scope','.day-hud','.day-toolbar','.checkout-panel','.customer-scene','.register','.scan-zone','.register-display','.tip-jar','.terminal-dock','.customer-feedback','.category-tabs','.shelf-wall','.stock-footer','.workbench-row'];
async function geometry(page:Page,testId:string){
 return page.getByTestId(testId).evaluate((root,selectors)=>{
  const base=root.getBoundingClientRect();
  return selectors.map(selector=>{const el=selector===':scope'?root:root.querySelector(selector);if(!el)throw Error('Missing region '+selector);const rect=el.getBoundingClientRect();return {selector,x:rect.x-base.x,y:rect.y-base.y,w:rect.width,h:rect.height};});
 },geometrySelectors);
}
function sameGeometry(before:Awaited<ReturnType<typeof geometry>>,after:Awaited<ReturnType<typeof geometry>>){
 expect(after.map(r=>r.selector)).toEqual(before.map(r=>r.selector));
 for(const [i,region] of before.entries())for(const key of ['x','y','w','h'] as const)expect(Math.abs(after[i]![key]-region[key]),region.selector+' '+key).toBeLessThanOrEqual(1.5);
}
async function detailsFill(page:Page,large=false){
 const result=await page.getByTestId('survivor-log').evaluate(root=>{
  const rect=(selector:string)=>root.querySelector(selector)!.getBoundingClientRect();
  const body=rect('.survivor-body'),reminder=rect('.survivor-reminder'),toggle=rect('.survivor-details-toggle'),details=rect('.survivor-details'),confirm=rect('.survivor-confirm'),screen=root.getBoundingClientRect();
  const scale=Number(document.documentElement.style.getPropertyValue('--game-scale'))||1;return {blank:(body.bottom-reminder.bottom)/scale,gapAbove:(toggle.top-body.bottom)/scale,gapBefore:(details.top-toggle.bottom)/scale,gapAfter:(confirm.top-details.bottom)/scale,footer:(screen.bottom-confirm.bottom)/scale,height:details.height/scale};
 });
 // On a small screen the summary may scroll; it may not reserve blank space.
 expect(result.blank).toBeLessThanOrEqual(9);
 expect(result.gapAbove).toBeLessThanOrEqual(8);
 expect(result.gapBefore).toBeLessThanOrEqual(5);
 expect(result.gapAfter).toBeLessThanOrEqual(5);
 expect(result.footer).toBeLessThanOrEqual(8);
 if(large)expect(result.height).toBeGreaterThan(148);
}
async function observe(page:Page){
 await page.evaluate(()=>{
  const samples:{stage:string;at:number;dock:string|null;customer:boolean;budget:boolean;terminal:boolean;css:string;animation:string;clock:string;day:string}[]=[];
  const cues:number[]=[];const counts:number[]=[];let particlePeak=0;
  const record=()=>{const amount=document.querySelector('[data-testid=survivor-balance] .voucher-amount > span:last-child');if(amount){const value=Number(amount.textContent);if(Number.isFinite(value)&&counts.at(-1)!==value)counts.push(value);}particlePeak=Math.max(particlePeak,document.querySelectorAll('[data-testid=voucher-particle]').length);const sequence=document.querySelector('[data-testid=dusk-sequence]');const stage=sequence?.getAttribute('data-stage')??'none';if(samples.at(-1)?.stage===stage)return;const selected=stage==='sunset'?document.querySelector('[data-testid=dusk-landscape]'):stage==='shutter'?document.querySelector('[data-testid=dusk-shutter]'):stage==='clock-hold'?document.querySelector('[data-testid=dusk-clock-digits]'):stage.startsWith('clock')?document.querySelector('[data-testid=dusk-clock]'):(stage==='boot'||stage==='dark')?document.querySelector('.terminal-desktop'):stage==='desktop'?document.querySelector('.terminal-app.auto-launch svg'):document.querySelector('.terminal-frame');
   samples.push({stage,at:performance.now(),dock:document.querySelector('[data-terminal-dock]')?.getAttribute('data-lifted')??null,customer:!!document.querySelector('.customer-portrait'),budget:!!document.querySelector('[data-testid=cart-total]'),terminal:!!document.querySelector('[data-testid=terminal-overlay]'),css:selected?getComputedStyle(selected).animationDuration:'',animation:selected?getComputedStyle(selected).animationName:'',clock:document.querySelector('[data-testid=dusk-clock-digits]')?.textContent??'',day:document.querySelector('[data-testid=dusk-clock-day]')?.textContent??''});
  };
  const observer=new MutationObserver(record);observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-stage']});
  window.addEventListener('apocalypse:clock-chime',event=>cues.push((event as CustomEvent<{index:number}>).detail.index));
  Object.assign(document,{survivorSamples:samples,survivorObserver:observer,survivorCues:cues,survivorCounts:counts,survivorParticlePeak:()=>particlePeak});record();
 });
}
test('survivor log actual revenue counts once, opens after dusk, and closes through shutter and clock',async({page})=>{
 test.setTimeout(45000);
 await page.setViewportSize({width:390,height:844});await start(page);
 await button(page,'瓶裝水 加入1件').click();await confirmOrder(page);await button(page,'開始營業').click();
 await expect(page.getByTestId('cart-total')).toBeVisible();const before=await save(page);
 await page.getByTestId('shelf-water').click();await deliver(page);await waitCustomer(page);
 const paid=await save(page),income=totals(paid.run.trading);expect(income.revenue).toBeGreaterThan(0);expect(paid.run.money).toBe(before.run.money+income.revenue);
 const sellingGeometry=await geometry(page,'day-screen');
 await observe(page);await closeDay(page);
 await expect(page.getByTestId('dusk-store')).toHaveAttribute('data-layout-locked','true');sameGeometry(sellingGeometry,await geometry(page,'dusk-store'));
 const log=page.getByTestId('survivor-log');await expect(log).toBeVisible();
 const pending=await save(page);expect(pending.run.deploymentPending).toBe(true);expect(pending.run.money).toBe(paid.run.money);
 await expect(page.getByTestId('dusk-customer-scene')).toBeVisible();await expect(page.locator('.customer-portrait')).toHaveCount(0);await expect(page.getByTestId('cart-total')).toHaveCount(0);
 await expect(log.getByTestId('survivor-customers')).toHaveText('1 位');await expect(log.getByTestId('survivor-transactions')).toHaveText('1 筆');await expect(log.getByTestId('survivor-rating-0')).toContainText('1 位');
 const balance=log.getByTestId('survivor-balance');await expect(balance).toHaveAttribute('data-opening',String(before.run.money));await expect(balance).toHaveAttribute('data-closing',String(paid.run.money));await expect(balance).toHaveText('物資券 '+paid.run.money);
 await expect(log.getByTestId('daily-revenue')).toContainText('物資券 '+income.revenue);
 await expect(log.getByRole('button')).toHaveCount(2);await expect(page.getByRole('button',{name:'關閉末日終端'})).toHaveCount(0);
 await page.keyboard.press('Escape');await page.mouse.click(2,2);await expect(log).toBeVisible();expect(await save(page)).toEqual(pending);
 await button(page,'查看交易明細').click();const details=page.getByTestId('survivor-details');await expect(details).toBeVisible();await expect(details).toHaveCSS('scrollbar-width','none');await expect(details).toContainText('+小費2');await detailsFill(page);await button(page,'收合交易明細').click();await expect(details).toHaveCount(0);expect(await save(page)).toEqual(pending);
 await button(page,'開始戰鬥部署').click();await expect.poll(async()=>!!(await save(page)).run.deploymentPending).toBe(false);
 await page.getByTestId('dusk-sequence').waitFor({state:'detached',timeout:12000});await expect(page.getByRole('region',{name:'防禦設備'})).toBeVisible();
 const recorded=await page.evaluate(()=>{const d=document as Document&{survivorSamples:{stage:string;at:number;dock:string|null;customer:boolean;budget:boolean;terminal:boolean;css:string;animation:string;clock:string;day:string}[];survivorObserver:MutationObserver;survivorCues:number[];survivorCounts:number[];survivorParticlePeak:()=>number};d.survivorObserver.disconnect();return {samples:d.survivorSamples,cues:d.survivorCues,counts:d.survivorCounts,particlePeak:d.survivorParticlePeak()};});
 expect(recorded.samples.map(s=>s.stage)).toEqual(['none','sunset','lift','boot','desktop','summary','return-desktop','dark','lower','docked','shutter','clock-in','clock-hold','clock-out','none']);
 for(const x of recorded.samples.slice(1,-1)){expect(x.customer).toBe(false);expect(x.budget).toBe(false);}
 const by=(stage:string)=>recorded.samples.find(s=>s.stage===stage)!;
 for(const [stage,ms] of [['sunset',1500],['lift',400],['boot',250],['desktop',350],['dark',180],['lower',320],['shutter',1400],['clock-in',1000],['clock-hold',2400],['clock-out',1200]] as const){expect(parseFloat(by(stage).css)*1000).toBeCloseTo(ms,2);}
 expect(by('dark').animation).toBe('terminal-screen-off');
 expect(by('docked')).toMatchObject({dock:'false',terminal:false});expect(by('shutter').at-by('docked').at).toBeGreaterThanOrEqual(365);
 expect(by('clock-hold')).toMatchObject({clock:'05:00 PM',day:'DAY 1'});expect(recorded.cues).toEqual([1,2]);expect(recorded.particlePeak).toBe(16);expect(recorded.counts[0]).toBe(before.run.money);expect(recorded.counts.at(-1)).toBe(paid.run.money);expect(recorded.counts.length).toBeGreaterThan(2);expect(recorded.counts).toEqual([...recorded.counts].sort((a,b)=>a-b));
 const after=await save(page);expect(after.run.money).toBe(paid.run.money);expect(after.run.trading).toEqual(pending.run.trading);expect(after.run.economy).toEqual(pending.run.economy);
 await page.reload();await button(page,'繼續遊戲').click();await expect(page.getByRole('region',{name:'防禦設備'})).toBeVisible();await expect(page.getByTestId('survivor-log')).toHaveCount(0);expect(await save(page)).toEqual(after);
});
test('survivor log final customer, scrollable details, save failure and reduced motion',async({page})=>{
 test.setTimeout(45000);await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:320,height:568});await start(page);await button(page,'開始營業').click();
 let finalGeometry:Awaited<ReturnType<typeof geometry>>|undefined;
 for(let i=0;i<4;i++){await page.getByTestId('reject-reply').click();if(i===3){await expect(page.getByTestId('angry-dialogue')).toBeVisible();await expect(page.getByTestId('survivor-log')).toHaveCount(0);finalGeometry=await geometry(page,'day-screen');}await waitCustomer(page);}
 const log=page.getByTestId('survivor-log');await expect(log).toBeVisible();const pending=await save(page);expect(pending.run.deploymentPending).toBe(true);await expect(log.getByTestId('survivor-customers')).toHaveText('4 位');await expect(log.getByTestId('survivor-transactions')).toHaveText('0 筆');await expect(log.getByTestId('survivor-rating-3')).toContainText('4 位');await expect(log.getByTestId('voucher-particle')).toHaveCount(0);
 expect(finalGeometry).toBeDefined();sameGeometry(finalGeometry!,await geometry(page,'dusk-store'));
 await page.reload();await button(page,'繼續遊戲').click();await expect(log).toBeVisible();expect(await save(page)).toEqual(pending);
 await button(page,'查看交易明細').click();const details=page.getByTestId('survivor-details');await expect(details).toBeVisible();await expect(details).toHaveCSS('scrollbar-width','none');await detailsFill(page);const size=await details.evaluate(e=>({height:e.clientHeight,scroll:e.scrollHeight}));expect(size.scroll).toBeGreaterThan(size.height);await details.evaluate(e=>e.scrollTop=e.scrollHeight);expect(await details.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);expect((await details.evaluate(e=>e.clientHeight))).toBe(size.height);
 await expect(button(page,'開始戰鬥部署')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.evaluate(()=>{Object.assign(window,{originalSetItem:Storage.prototype.setItem});Storage.prototype.setItem=()=>{throw Error('quota');};});
 await button(page,'開始戰鬥部署').click();await expect(log).toBeVisible();expect(await save(page)).toEqual(pending);
 await page.evaluate(()=>{Storage.prototype.setItem=(window as unknown as {originalSetItem:typeof Storage.prototype.setItem}).originalSetItem;});
 await button(page,'開始戰鬥部署').click();await expect(page.getByRole('region',{name:'防禦設備'})).toBeVisible();await expect(page.getByTestId('dusk-clock')).toHaveCount(0);const after=await save(page);expect(after.run.money).toBe(pending.run.money);expect(after.run.economy).toEqual(pending.run.economy);
 await enterNight(page);await button(page,'測試：結束夜晚').click();await expect(page.getByRole('heading',{name:'每日財務結算'})).toBeVisible();await button(page,'開啟新的一天').click();expect((await save(page)).run.economy.history).toHaveLength(1);
});
test('survivor log expanded receipt region uses all remaining space on a tall tablet',async({page})=>{
 await page.setViewportSize({width:524,height:928});await page.emulateMedia({reducedMotion:'reduce'});await start(page);await button(page,'開始營業').click();
 for(let i=0;i<4;i++){await page.getByTestId('reject-reply').click();await waitCustomer(page);}
 const log=page.getByTestId('survivor-log');await expect(log).toBeVisible();const before=await save(page);
 const confirm=button(page,'開始戰鬥部署'),collapsed=await confirm.boundingBox();
 await button(page,'查看交易明細').click();await detailsFill(page,true);
 const details=page.getByTestId('survivor-details');await expect(details).toHaveCSS('scrollbar-width','none');await expect(details.locator('.survivor-receipt')).toHaveCount(4);
 const expanded=await confirm.boundingBox();expect(Math.abs(expanded!.y-collapsed!.y)).toBeLessThanOrEqual(1);
 await button(page,'收合交易明細').click();await expect(details).toHaveCount(0);expect(await save(page)).toEqual(before);
});
test('survivor log summary selector preserves historical fees and penalties without writing cash',()=>{
 const base=newGame(undefined,42).run;
 const run={...base,money:308,trading:{...base.trading,index:3,receipts:[{orderIndex:0,mode:'exact' as const,rating:'非常滿意' as const,items:['water'],subtotal:16,tip:2,cost:8,processingFee:2},{orderIndex:1,mode:'penalty' as const,rating:'不滿意' as const,items:['water'],subtotal:0,tip:0,cost:10},{orderIndex:2,mode:'reject' as const,rating:'不滿意' as const,items:[],subtotal:0,tip:0,cost:0}]}};
 const snapshot=JSON.stringify(run);expect(survivorSummary(run)).toMatchObject({revenue:18,fees:2,goods:14,tip:2,penalty:10,opening:300,closing:308,customers:3,transactions:1,ratings:[1,0,0,2]});expect(JSON.stringify(run)).toBe(snapshot);
});
