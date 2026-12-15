import {settings} from './counterHelpers';
import type {Page} from '@playwright/test';
export async function openMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())return;if(await page.getByTestId('morning-screen').count())await page.getByRole('button',{name:'設定',exact:true}).click();}
export async function closeMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())await page.getByRole('button',{name:'返回採購',exact:true}).click();}
export async function startDeployment(page:Page){
 const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem('apocalypse-mart:save')??'null')?.run?.deploymentPending===true);
 if(pending){await page.getByRole('button',{name:'開始戰鬥部署',exact:true}).click();await page.getByTestId('dusk-sequence').waitFor({state:'detached',timeout:12000});}
}

export async function enterDeployment(page:Page){if(await page.getByTestId('morning-screen').count()){await page.getByRole('button',{name:'開始營業',exact:true}).click();}if(await page.getByTestId('day-screen').count()){await settings(page);page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'提前打烊',exact:true}).click();}await startDeployment(page);}
