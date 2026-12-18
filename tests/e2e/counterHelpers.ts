import type {Locator,Page} from '@playwright/test';
export async function dragTo(page:Page,from:Locator,to:Locator){
 await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();if(await page.locator('.customer-portrait').count())await page.waitForFunction(()=>{const p=document.querySelector('.customer-portrait');return !p||getComputedStyle(p).transform==='none'||getComputedStyle(p).transform==='matrix(1, 0, 0, 1, 0, 0)';});
 const a=(await from.boundingBox())!,b=(await to.boundingBox())!;
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.up();
}
export async function deliver(page:Page){await dragTo(page,page.getByTestId('scan-drop').locator('.cart-item').first(),page.getByTestId('customer-scene').locator('.customer-portrait'));}

export async function waitCustomer(page:Page){
 await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('apocalypse-mart:save')!).run.feedbackPending);
}
export async function settings(page:Page){
 if(await page.getByTestId('day-screen').count())await page.getByTestId('terminal-dock').click();
 await page.getByRole('button',{name:'設定',exact:true}).click();
}
