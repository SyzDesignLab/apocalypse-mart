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
 if(await existing.count())await existing.getByRole('button',{name:'關閉',exact:true}).click();
 await page.getByTestId('deployment-scene').getByRole('button',{name:'部署完成',exact:true}).click();
 await page.getByRole('dialog',{name:'部署完成'}).getByRole('button',{name:'確認完成',exact:true}).click();
}
