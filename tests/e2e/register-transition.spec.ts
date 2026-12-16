import {test,expect,type Page} from '@playwright/test';
import {confirmOrder} from './terminalHelpers';
import {deliver,waitCustomer} from './counterHelpers';
import {currentOrder} from '../../src/domain/checkout';
const key='apocalypse-mart:save';
const saved=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
async function open(page:Page){await page.goto('/');await page.getByRole('button',{name:'開始新遊戲'}).click();await page.getByRole('button',{name:'瓶裝水 加入1件',exact:true}).click();await confirmOrder(page);await page.getByRole('button',{name:'開始營業'}).click();}
type Frame={index:string|null;text:string;leaving:boolean;portraitAnimation:string;textAnimation:string;textDuration:string;portraitDuration:string;transform:string;opacity:string;box:number[];keyframes:Keyframe[]};
async function watch(page:Page){
 await page.evaluate(()=>{
  const frames:Frame[]=[];
  const record=()=>{
   const text=document.querySelector<HTMLElement>('[data-testid="cart-total-text"]'),tile=document.querySelector<HTMLElement>('[data-testid="cart-total"]'),portrait=document.querySelector('.customer-portrait');
   if(!text||!tile||!portrait)return;
   const s=getComputedStyle(text),p=getComputedStyle(portrait),leaving=portrait.classList.contains('customer-leaving'),index=text.getAttribute('data-customer-index'),value=text.textContent??'';
   const previous=frames.at(-1);if(previous&&previous.index===index&&previous.leaving===leaving&&previous.text===value)return;
   const r=tile.getBoundingClientRect(),effect=text.getAnimations()[0]?.effect;
   frames.push({index,text:value,leaving,portraitAnimation:p.animationName,textAnimation:s.animationName,textDuration:s.animationDuration,portraitDuration:p.animationDuration,transform:s.transform,opacity:s.opacity,box:[r.x,r.y,r.width,r.height],keyframes:effect instanceof KeyframeEffect?effect.getKeyframes():[]});
  };
  const observer=new MutationObserver(record);observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-customer-index']});record();Object.assign(document,{registerFrames:frames,registerObserver:observer});
 });
}
async function frames(page:Page){return page.evaluate(()=>{const d=document as Document&{registerFrames:Frame[];registerObserver:MutationObserver};d.registerObserver.disconnect();return d.registerFrames;});}
test('register transition preserves outgoing customer and fades only text in sync with portrait',async({page})=>{
 await open(page);await page.getByTestId('shelf-water').click();const before=await saved(page),oldOrder=currentOrder(before.run.trading)!,nextOrder=currentOrder({...before.run.trading,index:before.run.trading.index+1})!;
 expect(oldOrder.budget).not.toBe(nextOrder.budget);
 const oldText='預算 '+oldOrder.budget+'｜合計 16',newText='預算 '+nextOrder.budget+'｜合計 0';
 const tile=page.getByTestId('cart-total'),text=page.getByTestId('cart-total-text');
 await expect(tile).toHaveText(oldText);await expect(text).toHaveCSS('transform','none');await watch(page);
 await deliver(page);await expect(tile).toHaveText(oldText);
 const paid=await saved(page);expect(paid.run.trading.index).toBe(before.run.trading.index+1);expect(paid.run.money).toBe(before.run.money+18);
 await waitCustomer(page);await expect(tile).toHaveText(newText);
 const result=await frames(page),out=result.find(x=>x.leaving),incoming=result.find(x=>x.index===String(paid.run.trading.index));
 expect(out).toBeDefined();expect(incoming).toBeDefined();expect(out!.text).toBe(oldText);expect(out!.index).toBe(String(before.run.trading.index));
 expect(out!.textAnimation).toBe('register-total-out');expect(out!.portraitAnimation).toBe('customer-bounce-out');expect(out!.textDuration).toBe(out!.portraitDuration);
 expect(incoming!.leaving).toBe(false);expect(incoming!.text).toBe(newText);expect(incoming!.textAnimation).toBe('register-total-in');expect(incoming!.portraitAnimation).toBe('customer-bounce-in');expect(incoming!.textDuration).toBe(incoming!.portraitDuration);
 expect(out!.keyframes.map(f=>f.opacity)).toEqual(['1','0']);expect(incoming!.keyframes.map(f=>f.opacity)).toEqual(['0','1']);
 for(const frame of [out!,incoming!]){expect(frame.transform).toBe('none');expect(frame.keyframes.every(f=>!('transform' in f))).toBe(true);}
 for(const k of [2,3])expect(out!.box[k]!).toBeCloseTo(incoming!.box[k]!,2);expect(result.filter(x=>x.index===out!.index).every(x=>x.text===oldText)).toBe(true);
 await expect(text).toHaveCSS('opacity','1');expect((await saved(page)).run.money).toBe(paid.run.money);
});
test('register transition reduced motion and final customer do not reveal next or phantom budget',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page);const tile=page.getByTestId('cart-total'),text=page.getByTestId('cart-total-text');
 await expect(text).toHaveCSS('animation-name','none');await page.getByTestId('shelf-water').click();await deliver(page);await waitCustomer(page);
 await watch(page);const run=(await saved(page)).run;
 for(let i=run.trading.index;i<run.trading.orderIds.length;i++){const order=currentOrder({...run.trading,index:i})!;await expect(tile).toHaveText('預算 '+order.budget+'｜合計 0');await page.getByTestId('reject-reply').click();await expect(tile).toHaveText('預算 '+order.budget+'｜合計 0');await waitCustomer(page);}
 await expect(tile).toHaveCount(0);
 const result=await frames(page);expect(result.some(x=>x.leaving&&x.opacity==='0')).toBe(true);expect(result.every(x=>x.textAnimation==='none'&&x.transform==='none')).toBe(true);expect(result.every(x=>Number(x.index)<run.trading.orderIds.length)).toBe(true);
});
