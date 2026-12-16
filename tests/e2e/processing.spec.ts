import {startDeployment,enterNight} from './phaseHelpers';
import {confirmOrder,selectSupply} from './terminalHelpers';
import {settings} from './counterHelpers';
import {deliver,dragTo,waitCustomer} from './counterHelpers';
import {finishRadio,legacyMarketRun} from './radioHelpers';
import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {buyHotWater,brew,sendPrepared,brewAndSend} from '../../src/domain/processing';
import {purchase} from '../../src/domain/procurement';
import {settle,changeCart,directMode,checkoutPrice} from '../../src/domain/checkout';
import {dailyStatement} from '../../src/domain/economy';
import {processingConfig as c} from '../../src/data/processing';
const key='apocalypse-mart:save';
const save=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function start(page:Page){await page.goto('/');await button(page,'開始新遊戲').click();}
async function resume(page:Page){await page.reload();await button(page,'繼續遊戲').click();}
function close(run:Run){return advanceRun({...run,phase:'midnight',trading:{...run.trading,closed:true,cart:[]}});}
function ready(){
 let run=buyHotWater(newGame(undefined,42).run).run;
 run=purchase(run,'noodles',1).run;run=close(run);run=advanceRun(run);
 while(run.trading.orderIds[run.trading.index]!==c.orderId)run=settle(run,'reject').run;
 return run;
}
test('equipment purchase is atomic, morning only and no same-day order replacement',()=>{
 const run=newGame(undefined,42).run;
 const poor={...run,money:44};expect(buyHotWater(poor).run).toBe(poor);
 const bought=buyHotWater({...run,money:45}).run;expect(bought.money).toBe(0);expect(bought.trading).toEqual(run.trading);
 expect(buyHotWater(bought).run).toBe(bought);
 expect(dailyStatement(bought)).toMatchObject({equipment:45,cashChange:-45,openingCash:45});
 const next=close(bought);expect(next.economy.history[0]?.equipment).toBe(45);expect(next.trading.orderIds.filter(id=>id===c.orderId)).toHaveLength(1);
 expect(next.money).toBe(0);expect(dailyStatement(next).equipment).toBeUndefined();
 const daytime=advanceRun(run);expect(buyHotWater(daytime).run).toBe(daytime);expect(brew(daytime).run).toBe(daytime);
});
test('brewing consumes one raw ingredient, sending and checkout do not charge it twice',()=>{
 const run=ready();const cost=run.inventory.items.find(i=>i.productId==='noodles')!.totalCost;
 const raw=changeCart(run,'noodles',true);expect(directMode(raw.trading)).toBe('reject');
 const brewed=brew(run).run;expect(brewed.processing?.preparedCost).toBe(cost);expect(brewed.inventory.items.find(i=>i.productId==='noodles')).toBeUndefined();
 expect(brewed.money).toBe(run.money);expect(brewed.trading.index).toBe(run.trading.index);expect(brew(brewed).run).toBe(brewed);
 const scanned=sendPrepared(brewed).run;expect(sendPrepared(scanned).run).toBe(scanned);expect(directMode(scanned.trading)).toBe('exact');
 expect(checkoutPrice(run.trading,c.outputId)).toBe(run.trading.prices.noodles!+2);const sold=settle(scanned,'exact');expect(sold.receipt).toMatchObject({items:[c.outputId],subtotal:checkoutPrice(run.trading,c.outputId),cost,tip:2,processingFee:2,rules:3});expect(sold.run.processing?.preparedCost).toBe(0);expect(sold.run.inventory).toEqual(brewed.inventory);
 expect(dailyStatement(sold.run).profit).toBe(checkoutPrice(run.trading,c.outputId)+2-cost);
});
test('unsold prepared output is discarded at settlement without a second cash charge',()=>{
 const brewed=brew(ready()).run;const cost=brewed.processing!.preparedCost;
 const rejected=settle(sendPrepared(brewed).run,'reject').run;expect(rejected.processing?.preparedCost).toBe(cost);
 const summary=dailyStatement(rejected);expect(summary.waste).toBe(cost);expect(summary.profit).toBe(-cost);
 const next=close(rejected);expect(next.money).toBe(rejected.money);expect(next.processing?.preparedCost).toBe(0);expect(next.economy.history.at(-1)?.waste).toBe(cost);
 expect(dailyStatement(next).waste).toBeUndefined();
});
async function prepDay(page:Page){
 await start(page);await selectSupply(page,'加工台','熱水機');await confirmOrder(page);
 await page.getByRole('group',{name:'商品分類'}).getByRole('button',{name:'全部',exact:true}).click();await button(page,'泡麵 加入1件').click();await confirmOrder(page);
 await button(page,'開始營業').click();page.once('dialog',d=>d.accept());await settings(page);await button(page,'提前打烊').click();
 await startDeployment(page);await enterNight(page);for(const n of ['測試：結束夜晚','開啟新的一天'])await button(page,n).click();await finishRadio(page);
 await button(page,'開始營業').click();
 const saved=await save(page);let run=saved.run;while(run.trading.orderIds[run.trading.index]!==c.orderId)run=settle(run,'reject').run;
 await page.evaluate(({key,saved,run})=>localStorage.setItem(key,JSON.stringify({...saved,run})),{key,saved,run});await resume(page);
}
test('workbench browser auto-sends a single prepared output, closes and persists across refresh',async({page})=>{
 await prepDay(page);await expect(page.getByTestId('order-dialogue')).toContainText('沖泡');const before=await save(page);
 await button(page,'加工台 1').click();await page.getByRole('button',{name:/泡麵 ×/}).click();await button(page,'撕開紙蓋').click();for(const n of ['醬包','粉包']){await button(page,n).click();const seam=page.getByTestId('tear-seam');const b=(await seam.boundingBox())!;await page.mouse.click(b.x+3,b.y+b.height/2);await expect(seam).toBeVisible();await page.mouse.move(b.x+3,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width*.4,b.y+b.height/2,{steps:4});await page.mouse.up();await expect(seam).toBeVisible();const left=b.x+3,right=b.x+b.width-3,y=b.y+b.height/2;await page.mouse.move(n==='醬包'?left:right,y);await page.mouse.down();await page.mouse.move((left+right)/2,y,{steps:6});await expect(seam.locator('..')).toHaveAttribute('data-direction',n==='醬包'?'right':'left');const progress=seam.getByTestId('tear-progress');const r=(await seam.boundingBox())!,pr=(await progress.boundingBox())!;expect(Math.abs(n==='醬包'?pr.x-r.x:pr.x+pr.width-r.x-r.width)).toBeLessThan(2);await expect(seam.locator('..').locator('.tear-flap')).toBeVisible();await page.mouse.move(n==='醬包'?right:left,y,{steps:6});await page.mouse.up();await expect(seam).toHaveCount(0);await expect(page.getByTestId('auto-pour')).toBeVisible();await expect(page.getByTestId('auto-pour')).toHaveCount(0);}await pourWater(page);await finishWithSticks(page);const brewed=await save(page);expect(brewed.run.money).toBe(before.run.money);expect(brewed.run.processing.preparedCost).toBeGreaterThan(0);
 expect(brewed.run.trading.cart).toEqual([c.outputId]);await expect(page.getByRole('dialog',{name:'加工台 1 熱水機'})).toHaveCount(0);
 await resume(page);expect(await save(page)).toEqual(brewed);await deliver(page);
 const after=await save(page);expect(after.run.processing.preparedCost).toBe(0);expect(after.run.trading.receipts.at(-1).mode).toBe('exact');await resume(page);expect(await save(page)).toEqual(after);
});
test('V8 save preserves current day and permits device purchase after migration',async({page})=>{
 await start(page);const old=await save(page);old.version=8;old.run=legacyMarketRun(old.run);
 await page.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});await resume(page);expect(await save(page)).toEqual({...old,version:12});
 await selectSupply(page,'加工台','熱水機');await confirmOrder(page);const bought=await save(page);expect(bought.run.money).toBe(old.run.money-45);expect(bought.run.trading).toEqual(old.run.trading);
});

function pairRun(){
 const g=newGame(undefined,42);
 let run=purchase(buyHotWater(g.run).run,'noodles',2).run;
 run=advanceRun(close(close(run)));
 const i=run.trading.orderIds.indexOf(c.orderId+'-pair');
 expect(i).toBeGreaterThanOrEqual(0);
 for(let j=0;j<i;j++)run=settle(run,'reject').run;
 return {...g,run};
}
test('two prepared cups consume separate costs and are settled as one cart',()=>{
 const {run}=pairRun(),original=run.inventory.items.find(i=>i.productId==='noodles')!.totalCost;
 const one=brewAndSend(run).run;expect(one.trading.cart).toEqual([c.outputId]);
 expect(one.processing?.preparedCosts).toHaveLength(1);expect(one.money).toBe(run.money);
 const two=brewAndSend(one).run;expect(two.trading.cart).toEqual([c.outputId,c.outputId]);
 expect(two.processing?.preparedCosts).toHaveLength(2);expect(two.processing?.preparedCost).toBe(original);expect(brewAndSend(two).run).toBe(two);
 const paid=settle(two,'exact');expect(paid.receipt).toMatchObject({items:[c.outputId,c.outputId],cost:original,processingFee:4,rules:3,subtotal:checkoutPrice(two.trading,c.outputId)*2});
 expect(dailyStatement(paid.run).processingFees).toBe(4);expect(dailyStatement(paid.run).sales).toBe(paid.receipt!.subtotal);expect(dailyStatement(paid.run).profit).toBe(paid.receipt!.subtotal+2-original);
 expect(paid.run.processing?.preparedCosts).toEqual([]);expect(paid.run.inventory.items).toEqual([]);expect(paid.run.money).toBe(run.money+paid.receipt!.subtotal+2);
});
type FinishFrame={stage:string;before:string;lid:boolean;sticks:boolean};
async function observeFinish(page:Page){
 await page.evaluate(key=>{
  const bench=document.querySelector('dialog.interactive-bench')!;
  const frames:FinishFrame[]=[];
  const record=()=>{const closing=!!bench.querySelector('[data-testid="closing-paper-lid"]'),lid=!!bench.querySelector('[data-testid="closed-paper-lid"]'),sticks=!!bench.querySelector('[data-testid="placing-chopsticks"]');const stage=closing?'lid':sticks?'sticks':null;if(stage&&frames.at(-1)?.stage!==stage)frames.push({stage,before:localStorage.getItem(key)!,lid,sticks});};
  const observer=new MutationObserver(record);observer.observe(bench,{childList:true,subtree:true,attributes:true,attributeFilter:['data-testid','class']});
  Object.assign(document,{finishFrames:frames,finishObserver:observer});
 },key);
}
async function assertFinish(page:Page,before:unknown){
 await expect.poll(async()=>JSON.stringify(await save(page))).not.toBe(JSON.stringify(before));
 // Read the observed DOM transitions, not a time-sensitive locator after the fact.
 const frames=await page.evaluate(()=>{const result=document as Document&{finishFrames?:FinishFrame[];finishObserver?:MutationObserver};result.finishObserver?.disconnect();return result.finishFrames??null;});
 expect(frames).not.toBeNull();
 expect(frames?.map(({stage,lid,sticks})=>({stage,lid,sticks}))).toEqual([{stage:'lid',lid:false,sticks:false},{stage:'sticks',lid:true,sticks:true}]);
 for(const frame of frames??[])expect(JSON.parse(frame.before)).toEqual(before);
}
async function finishWithSticks(page:Page){const source=page.getByTestId('chopsticks-source'),target=page.getByTestId('chopsticks-target');await expect(source).toBeEnabled();await expect(target).toBeVisible();await expect(button(page,'蓋回紙蓋')).toHaveCount(0);await source.click();await expect(target).toBeVisible();const before=await save(page);await dragTo(page,source,page.getByRole('dialog',{name:'加工台 1 熱水機'}).locator('h2'));expect(await save(page)).toEqual(before);await expect(source).toBeEnabled();await observeFinish(page);await dragTo(page,source,target);await assertFinish(page,before);}
async function seasonCup(page:Page){
 await page.getByRole('button',{name:/泡麵 ×/}).click();await button(page,'撕開紙蓋').click();
 for(const n of ['醬包','粉包']){await button(page,n).click();const seam=page.getByTestId('tear-seam');await seam.focus();for(let i=0;i<10;i++)await seam.press('ArrowRight');await expect(seam).toHaveCount(0);await expect(page.getByTestId('auto-pour')).toHaveCount(0);}
}
// Observe before clicking, so even a busy CI worker cannot miss the one-second stream.
type WaterFrame={start:number[];end:number[];hit:boolean;stroke:string;opacity:number;dash:string;highlight:string;ripple:string;surface:boolean;locked:boolean;before:string;time:number};
type WaterRecord={flow?:WaterFrame;filled?:{time:number;before:string;steam:boolean;surface:boolean;unlocked:boolean;animation:string}};
async function pourWater(page:Page,reduced=false){
 const before=await save(page);
 await expect(page.getByTestId('water-flow')).toHaveCount(0);await expect(page.getByTestId('water-steam')).toHaveCount(0);
 await page.evaluate(key=>{
  const bench=document.querySelector('dialog.interactive-bench')!;
  const record:WaterRecord={};
  const observe=()=>{
   const stream=bench.querySelector<SVGPathElement>('[data-testid="water-stream"]'),sticks=bench.querySelector<HTMLButtonElement>('[data-testid="chopsticks-source"]')!;
   if(stream&&!record.flow){
    const start=stream.getPointAtLength(0),end=stream.getPointAtLength(stream.getTotalLength()),bounds=stream.getBoundingClientRect(),mid={x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2}; // vertical stream: actual painted box center, including top-layer CSS scale
    const style=getComputedStyle(stream),highlight=bench.querySelector('.water-highlight')!,ripple=bench.querySelector('.water-ripple')!;
    record.flow={start:[start.x,start.y],end:[end.x,end.y],hit:document.elementFromPoint(mid.x,mid.y)===stream,stroke:style.stroke,opacity:Number(style.strokeOpacity),dash:style.strokeDasharray,highlight:getComputedStyle(highlight).animationName,ripple:getComputedStyle(ripple).animationName,surface:!!bench.querySelector('[data-testid="water-surface"]'),locked:sticks.disabled,before:localStorage.getItem(key)!,time:performance.now()};
   }
   if(record.flow&&!stream&&!record.filled&&!sticks.disabled){
    const steam=bench.querySelector('[data-testid="water-steam"]');
    record.filled={time:performance.now(),before:localStorage.getItem(key)!,steam:!!steam,surface:!!bench.querySelector('[data-testid="water-surface"]'),unlocked:!sticks.disabled,animation:steam?getComputedStyle(steam).animationName:''};
   }
  };
  const observer=new MutationObserver(observe);observer.observe(bench,{subtree:true,childList:true,attributes:true});Object.assign(document,{waterRecord:record,waterObserver:observer});
 },key);
 await button(page,'熱水機出水').click();
 await expect(page.getByTestId('chopsticks-source')).toBeEnabled();
 await expect(page.getByTestId('water-flow')).toHaveCount(0);await expect(page.getByTestId('water-steam')).toBeVisible();await expect(page.getByTestId('water-surface')).toBeVisible();
 const result=await page.evaluate(()=>{const d=document as Document&{waterRecord:WaterRecord;waterObserver:MutationObserver};d.waterObserver.disconnect();return d.waterRecord;});
 expect(result.flow).toBeDefined();expect(result.filled).toBeDefined();const flow=result.flow!,filled=result.filled!;
 // Hit-test the middle of the actual stream: DOM existence alone missed the opaque lid bug.
 expect(flow.start).toEqual([110,98]);expect(flow.end).toEqual([110,151]);expect(flow.hit).toBe(true);expect(flow.stroke).toBe('rgb(148, 220, 231)');expect(flow.opacity).toBeGreaterThan(.7);expect(flow.dash).toBe('none');
 expect(flow.highlight).toBe(reduced?'none':'water-running');expect(flow.ripple).toBe(reduced?'none':'water-ripple');expect(flow.surface).toBe(true);expect(flow.locked).toBe(true);
 expect(filled.steam).toBe(true);expect(filled.surface).toBe(true);expect(filled.unlocked).toBe(true);expect(filled.animation).toBe(reduced?'none':'water-steam');expect(filled.time-flow.time).toBeGreaterThanOrEqual(900);
 expect(JSON.parse(flow.before)).toEqual(before);expect(JSON.parse(filled.before)).toEqual(before);expect(await save(page)).toEqual(before);
}
async function fillCup(page:Page){await seasonCup(page);await pourWater(page);}
async function makeCup(page:Page){await fillCup(page);await finishWithSticks(page);}
test('pair order keeps workbench open after first cup and auto closes after second',async({page})=>{
 // Two full animated preparations, checkout, dusk summary and next-day persistence.
 // WebKit CI reached different late stages at the default 30s total budget.
 test.setTimeout(60_000);
 const game=pairRun();await page.goto('/');await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify(game)),{key,game});await resume(page);
 await expect(page.getByTestId('order-dialogue')).toContainText('兩份');await button(page,'加工台 1').click();const bench=page.getByRole('dialog',{name:'加工台 1 熱水機'});
 await expect(bench.getByRole('button',{name:'關閉',exact:true})).toHaveCount(0);await makeCup(page);await expect(bench).toBeVisible();await expect(bench).toContainText('1/2');
 expect((await save(page)).run.trading.cart).toEqual([c.outputId]);
 await expect(bench.getByRole('button',{name:/泡麵 ×/})).toBeEnabled();await makeCup(page);await expect(bench).toHaveCount(0);
 const two=await save(page);expect(two.run.trading.cart).toEqual([c.outputId,c.outputId]);await resume(page);expect(await save(page)).toEqual(two);
 await deliver(page);await expect(page.getByTestId('tip-float')).toHaveText('小費+2');await expect(page.getByTestId('processing-float')).toHaveCount(0);await expect(page.getByTestId('tip-float')).toHaveCount(0);await expect(page.getByTestId('processing-float')).toHaveText('加工費+4');const paid=await save(page);expect(paid.run.trading.receipts.at(-1).items).toEqual([c.outputId,c.outputId]);expect(paid.run.money).toBe(two.run.money+checkoutPrice(game.run.trading,c.outputId)*2+2);
 await waitCustomer(page);if(paid.run.phase==='day'){page.once('dialog',d=>d.accept());await settings(page);await button(page,'提前打烊').click();}
 const summary=page.getByRole('region',{name:'今日營業紀錄'});await summary.getByRole('button',{name:'查看交易明細'}).click();await expect(summary).toContainText('+小費2');await expect(summary).toContainText('+加工費4');await expect(summary).toContainText('物資券 '+(paid.run.trading.receipts.at(-1).subtotal-4));
 await startDeployment(page);await enterNight(page);for(const name of ['測試：結束夜晚'])await button(page,name).click();const finance=page.getByRole('region',{name:'財務結算'});await expect(finance.getByText('加工費收入',{exact:true})).toBeVisible();await expect(finance.locator(':scope > .finance-rows').getByText('商品及紙袋收入',{exact:true}).locator('..')).toContainText('物資券 '+(paid.run.trading.receipts.at(-1).subtotal-4));
 await button(page,'開啟新的一天').click();await finishRadio(page);const next=await save(page);expect(next.run.money).toBe(paid.run.money);expect(next.run.economy.history.at(-1).processingFees).toBe(4);await resume(page);expect(await save(page)).toEqual(next);
});

test('historic hot noodle sale at old premium stays readable without re-crediting or fee split',async({page})=>{const g=pairRun(),run=brewAndSend(brewAndSend(g.run).run).run;const result=settle(run,'exact');const receipts=[...result.run.trading.receipts];const {processingFee:_fee,...old}=receipts.at(-1)!;const extra=2*(c.legacyPremium-c.premium);receipts[receipts.length-1]={...old,rules:2,subtotal:old.subtotal+extra};const historical={...g,run:{...result.run,money:result.run.money+extra,trading:{...result.run.trading,receipts}}};await page.goto('/');await page.evaluate(({key,historical})=>localStorage.setItem(key,JSON.stringify(historical)),{key,historical});await resume(page);expect(await save(page)).toEqual(historical);expect(dailyStatement(historical.run).processingFees).toBeUndefined();});

test('chopsticks can be dragged by a phone touch gesture; tray scrolls with no scrollbar',async({browser,baseURL})=>{const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},baseURL});try{const page=await context.newPage(),game=pairRun();await page.goto('/');await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify(game)),{key,game});await resume(page);await button(page,'加工台 1').tap();const tray=page.getByTestId('utensil-tray');expect(await tray.evaluate(e=>e.scrollWidth>e.clientWidth)).toBe(true);await expect(tray).toHaveCSS('scrollbar-width','none');await tray.evaluate(e=>e.scrollLeft=e.scrollWidth);expect(await tray.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);await tray.evaluate(e=>e.scrollLeft=0);await fillCup(page);const from=page.getByTestId('chopsticks-source'),to=page.getByTestId('chopsticks-target');await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();const a=(await from.boundingBox())!,b=(await to.boundingBox())!,x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;const before=await save(page),cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=10;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/10,y:y+(ty-y)*i/10}]});await expect(page.getByTestId('chopsticks-ghost')).toBeVisible();await observeFinish(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await assertFinish(page,before);const after=await save(page);expect(after.run.trading.cart).toEqual([c.outputId]);expect(after.run.money).toBe(before.run.money);expect(after.run.processing.preparedCosts).toHaveLength(1);}finally{await context.close();}});

test('water flow remains visible with reduced motion and clears on close',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});const game=pairRun();
 await page.goto('/');await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify(game)),{key,game});await resume(page);
 const before=await save(page);await button(page,'加工台 1').click();await seasonCup(page);await pourWater(page,true);
 await button(page,'關閉加工台').click();await expect(page.getByRole('dialog',{name:'加工台 1 熱水機'})).toHaveCount(0);expect(await save(page)).toEqual(before);
 await button(page,'加工台 1').click();await expect(page.getByTestId('water-flow')).toHaveCount(0);await expect(page.getByTestId('water-surface')).toHaveCount(0);await expect(page.getByTestId('water-steam')).toHaveCount(0);await expect(page.getByRole('button',{name:/泡麵 ×/})).toBeEnabled();expect(await save(page)).toEqual(before);
});
