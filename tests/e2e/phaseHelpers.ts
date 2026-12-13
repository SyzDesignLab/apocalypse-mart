import type {Page} from '@playwright/test';
export async function openMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())return;if(await page.getByTestId('morning-screen').count())await page.getByRole('button',{name:'設定',exact:true}).click();}
export async function closeMorningSettings(page:Page){if(await page.getByTestId('morning-settings').count())await page.getByRole('button',{name:'返回採購',exact:true}).click();}
export async function startDeployment(page:Page){const button=page.getByRole('button',{name:'開始戰鬥部署',exact:true});if(await button.count())await button.click();}
