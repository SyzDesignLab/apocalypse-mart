import {settings} from './counterHelpers';
import type {Page} from '@playwright/test';
export async function openMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())return;if(await page.getByTestId('morning-screen').count())await page.getByRole('button',{name:'設定',exact:true}).click();}
export async function closeMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())await page.getByRole('button',{name:'返回採購',exact:true}).click();}
export async function startDeployment(page:Page){
 const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem('apocalypse-mart:save')??'null')?.run?.deploymentPending===true);
 if(!pending)return;
 // These legacy callers verify domain transactions/phase gates, not the new animation.
 // Use the supported reduced-motion path only for this transition; restore the page
 // preference afterwards. survivor-log.spec.ts separately checks every normal-motion stage.
 const reduced=await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 if(!reduced)await page.emulateMedia({reducedMotion:'reduce'});
 try{
  await page.getByRole('button',{name:'開始戰鬥部署',exact:true}).click();
  await page.getByTestId('dusk-sequence').waitFor({state:'detached',timeout:12000});
 }finally{if(!reduced)await page.emulateMedia({reducedMotion:'no-preference'});}
}

export async function enterDeployment(page:Page){if(await page.getByTestId('morning-screen').count()){await page.getByRole('button',{name:'開始營業',exact:true}).click();}if(await page.getByTestId('day-screen').count()){await settings(page);await page.getByRole('button',{name:'提前打烊',exact:true}).click();await page.getByRole('dialog',{name:'提前打烊確認'}).getByRole('button',{name:'確認打烊',exact:true}).click();}await startDeployment(page);}

// Deployment completion uses the bottom action and explicit confirmation.
export async function enterNight(page:Page){
 const existing=page.locator('dialog.deployment-dialog[open]');
 if(await existing.count()){const close=existing.getByRole('button',{name:/^關閉(設定)?$/});await close.click();}
 await page.getByTestId('deployment-scene').getByRole('button',{name:'部署完成',exact:true}).click();
 await page.getByRole('dialog',{name:'部署完成'}).getByRole('button',{name:'確認完成',exact:true}).click();
}

 
// Legacy economy/phase tests intentionally isolate the daily ledger from combat balance.
// Seed a deterministic last-wave checkpoint through the same saved-state path as refresh;
// the actual production tick must complete combat and acknowledge its report. No debug UI.
import {createNightCombat,waveSchedule,zombieCatalog,type NightCombat} from '../../src/domain/nightCombat';
import {expect} from '@playwright/test';
export function victoryCheckpoint(day:number):NightCombat{
 const schedule=waveSchedule(day),base=createNightCombat(),elapsed=Math.ceil(schedule.at(-1)!.at/100)*100;
 const appeared=Object.fromEntries(zombieCatalog.map(z=>[z.id,schedule.filter(e=>e.kind===z.id).length]));
 return {...base,elapsed,cursor:schedule.length,wave:schedule.at(-1)!.wave,stats:{...base.stats,appeared,killed:{...appeared}}};
}
export async function finishNight(page:Page,expand=true){
 const pause=page.getByRole('button',{name:'暫停夜晚',exact:true});
 if(await pause.count())await pause.click();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('apocalypse-mart:save')!));
 expect(saved.run.phase).toBe('night');
 saved.run.nightCombat=victoryCheckpoint(saved.run.day);saved.run.defensePaused=true;
 await page.evaluate(s=>localStorage.setItem('apocalypse-mart:save',JSON.stringify(s)),saved);
 const reduced=await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 if(!reduced)await page.emulateMedia({reducedMotion:'reduce'});
 try{
  await page.reload();await page.getByRole('button',{name:'繼續遊戲',exact:true}).click();
  await page.getByRole('button',{name:'繼續夜晚',exact:true}).click();
  await expect(page.getByTestId('battle-result')).toBeVisible();
  await expect(page.getByTestId('battle-result').getByRole('heading',{name:'防禦成功'})).toBeVisible();
  await page.getByRole('button',{name:'進入每日結算',exact:true}).click();
  if(expand)await page.getByRole('button',{name:'查看完整財務',exact:true}).click();
 }finally{if(!reduced)await page.emulateMedia({reducedMotion:'no-preference'});}
}
