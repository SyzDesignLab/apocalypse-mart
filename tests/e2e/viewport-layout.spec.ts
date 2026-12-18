import {test,expect,type Page,type Locator} from '@playwright/test';
import {newGame,advanceRun,type Run} from '../../src/domain/session';
import {actDefense,tickDefense} from '../../src/domain/defenseSession';
import {startDeployment} from './phaseHelpers';
import {settings} from './counterHelpers';
const key='apocalypse-mart:save';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const game=newGame(undefined,42);
const dusk:Run={...game.run,money:1000,phase:'dusk',trading:{...game.run.trading,closed:true}};
const sizes=[{width:320,height:568},{width:1024,height:480},{width:390,height:844}];
async function resume(page:Page,run:Run){
 await page.goto('/');
 await page.evaluate(({key,game,run})=>localStorage.setItem(key,JSON.stringify({...game,run})),{key,game,run});
 await page.reload();await button(page,'繼續遊戲').click();
}
// Visibility alone accepts partially clipped items. Check the actual scaled canvas and hit target.
async function inside(target:Locator,hit=false){
 await expect(target).toBeVisible();
 await expect.poll(()=>target.evaluate((el,checkHit)=>{
  const r=el.getBoundingClientRect(),frame=document.querySelector('.game-viewport')!.getBoundingClientRect();
  const x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);
  return r.width>0&&r.height>0&&r.left>=frame.left-1&&r.right<=frame.right+1&&r.top>=frame.top-1&&r.bottom<=frame.bottom+1&&(!checkHit||el.contains(top));
 },hit)).toBe(true);
}
async function fixedRoot(page:Page){
 const shell=page.locator('.game-shell');
 await expect(shell).toHaveCSS('overflow-y','clip');
 expect(await shell.evaluate(el=>{el.scrollTop=500;el.scrollLeft=500;return [el.scrollTop,el.scrollLeft];})).toEqual([0,0]);
}
async function scrollToEnd(list:Locator){
 await expect(list).toHaveCSS('scrollbar-width','none');
 await expect(list).toHaveCSS('overflow-y','auto');
 await expect.poll(()=>list.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeGreaterThan(0);
 await list.evaluate(e=>e.scrollTop=e.scrollHeight);
 await expect.poll(()=>list.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
}
for(const outcome of ['defended','breached'] as const){
 test('viewport layout '+outcome+' report and expanded summary stay actionable',async({page})=>{
  test.setTimeout(45000);
  let run=advanceRun(outcome==='defended'?actDefense(dusk,{kind:'purchase',orders:Array.from({length:8},(_,i)=>({slot:i+1,type:'prototype-turret'}))}).run:dusk);
  for(let i=0;i<1200&&run.phase==='night';i++)run=tickDefense(run);
  expect(run.phase).toBe('midnight');expect(run.battleResult?.outcome).toBe(outcome);
  await page.setViewportSize(sizes[0]!);await resume(page,run);
  if(outcome==='breached'){for(const size of sizes){await page.setViewportSize(size);await fixedRoot(page);await inside(button(page,'查看完整戰報'),true);}await button(page,'查看完整戰報').click();}
  const report=page.getByTestId('battle-result'),body=report.locator('.report-scroll'),header=report.locator('.report-header'),next=button(page,'進入每日結算');
  for(const size of sizes){
   await page.setViewportSize(size);
   await fixedRoot(page);await inside(header);await inside(next,true);
   const before=await next.boundingBox(),head=await header.boundingBox();
   await body.evaluate(e=>e.scrollTop=0);await scrollToEnd(body);
   expect(await next.boundingBox()).toEqual(before);expect(await header.boundingBox()).toEqual(head);
   await inside(next,true);await fixedRoot(page);
  }
  await inside(button(page,'跳過動畫'),true);await button(page,'跳過動畫').click();
  await next.click();
  const summary=page.getByTestId('daily-summary'),summaryBody=summary.locator('.daily-scroll'),tomorrow=button(page,'開啟新的一天');
  await inside(tomorrow,true);await button(page,'查看完整財務').click();
  for(const size of sizes){
   await page.setViewportSize(size);await fixedRoot(page);
   await inside(summary.locator('.report-header'));await inside(tomorrow,true);
   const before=await tomorrow.boundingBox(),head=await summary.locator('.report-header').boundingBox();
   await summaryBody.evaluate(e=>e.scrollTop=0);await scrollToEnd(summaryBody);
   expect(await tomorrow.boundingBox()).toEqual(before);expect(await summary.locator('.report-header').boundingBox()).toEqual(head);
   await inside(tomorrow,true);
  }
  await tomorrow.click();
  await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).run.day,key)).toBe(2);
 });
}
test('viewport layout night camera and fixed purchase controls remain accessible',async({page})=>{
 test.setTimeout(45000);
 const run=advanceRun(actDefense(dusk,{kind:'purchase',orders:[{slot:1,type:'prototype-turret'}]}).run);
 await page.setViewportSize(sizes[0]!);await resume(page,run);
 const scene=page.getByTestId('night-scene'),stage=scene.locator('.night-stage'),hud=page.getByTestId('night-hud'),palette=scene.locator('.defense-palette'),hp=page.getByTestId('deployment-gate-hp'),selector=page.getByTestId('defense-select-mortar-tower');
 for(const size of sizes){
  await page.setViewportSize(size);await fixedRoot(page);
  await inside(hud);await inside(hp);await inside(palette);await inside(selector,true);
  await expect.poll(()=>stage.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await expect.poll(()=>stage.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(2);
 }
 await selector.click();await page.getByTestId('defense-slot-2').click();
 const buy=button(page,'確認購買防禦設備'),cancel=button(page,'取消選取設備');
 await inside(buy,true);await inside(cancel,true);await inside(selector,true);
 const before=await hud.boundingBox(),bottom=await palette.boundingBox();
 const zoomBounds=(await stage.boundingBox())!;await stage.dispatchEvent('wheel',{deltaY:-100,clientX:zoomBounds.x+zoomBounds.width/2,clientY:zoomBounds.y+zoomBounds.height/2,bubbles:true,cancelable:true});
 await expect.poll(()=>stage.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeGreaterThan(0);
 await stage.evaluate(e=>{e.scrollTop=e.scrollHeight;e.scrollLeft=e.scrollWidth;});
 expect(await hud.boundingBox()).toEqual(before);expect(await palette.boundingBox()).toEqual(bottom);
 await inside(buy,true);await fixedRoot(page);await buy.click();
 await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).run.nightCombat.stats.purchases,key)).toBe(1);
 await button(page,'全景 1.25×').click();
 await button(page,'暫停夜晚').click();await page.getByTestId('defense-slot-1').click();
 await inside(page.getByTestId('equipment-info'));await inside(button(page,'關閉設備詳情'),true);await inside(palette);await inside(hp);
 await button(page,'關閉設備詳情').click();await inside(button(page,'繼續夜晚'),true);await fixedRoot(page);
});

test('viewport layout other phase transitions keep the canvas and main actions accessible',async({page})=>{
 test.setTimeout(45000);
 await page.setViewportSize(sizes[0]!);await page.emulateMedia({reducedMotion:'reduce'});
 const run:Run={...game.run,phase:'midnight',trading:{...game.run.trading,closed:true}};
 await resume(page,run);await button(page,'開啟新的一天').click();
 const radio=page.getByTestId('market-radio');
 await expect(radio).toBeVisible();await fixedRoot(page);
 await inside(radio.getByRole('button',{name:'開始新的一天',exact:true}),true);
 await radio.getByRole('button',{name:'開始新的一天',exact:true}).click();
 await inside(button(page,'開始營業'),true);await fixedRoot(page);await button(page,'開始營業').click();
 await expect(page.getByTestId('day-screen')).toBeVisible();await fixedRoot(page);await settings(page);
 await button(page,'提前打烊').click();await button(page,'確認打烊').click();
 await inside(button(page,'開始戰鬥部署'),true);await fixedRoot(page);await startDeployment(page);
 await inside(button(page,'部署完成'),true);await inside(page.getByTestId('deployment-gate-hp'));await fixedRoot(page);
});

test('viewport layout dawn skip remains completely within the fixed canvas',async({page})=>{
 const run={...game.run,phase:'midnight' as const,trading:{...game.run.trading,closed:true}};
 await page.emulateMedia({reducedMotion:'no-preference'});
 await resume(page,run);await page.clock.install();
 await button(page,'開啟新的一天').click();
 for(const size of sizes){await page.setViewportSize(size);await inside(button(page,'略過轉場'),true);}
 await button(page,'略過轉場').click();await expect(page.getByTestId('market-radio')).toBeVisible();
});
