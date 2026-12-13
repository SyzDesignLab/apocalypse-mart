import type {Page} from '@playwright/test';
export async function dismissReceipt(page:Page){const receipt=page.getByRole('dialog',{name:'進貨清單'});if(await receipt.count()){const skip=receipt.getByRole('button',{name:'略過動畫'});if(await skip.isVisible())await skip.click();await receipt.getByRole('button',{name:'繼續購物'}).click();}}
export async function confirmOrder(page:Page){await page.getByRole('button',{name:'確認訂購',exact:true}).click();await dismissReceipt(page);}
export async function removeLine(page:Page,id:string){const btn=page.getByRole('button',{name:id+' 減少',exact:true});while(await btn.count())await btn.click();}
export async function selectSupply(page:Page,category:string,name:string){await page.getByRole('group',{name:'商品分類',exact:true}).getByRole('button',{name:category,exact:true}).click();await page.getByRole('button',{name:name+' 加入1件',exact:true}).click();}
