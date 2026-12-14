import {test,expect} from '@playwright/test';
import {newGame} from '../../src/domain/session';
import {products} from '../../src/data/products';
const key='apocalypse-mart:save';
test('reminder ticker keeps balances fixed and loops three exact messages in order',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'開始新遊戲'}).click();
 const strip=page.getByTestId('defense-reminders'),track=page.getByTestId('reminder-track'),money=page.getByTestId('money'),cap=page.getByTestId('reserved-capacity');
 await expect(strip).toBeVisible();await expect(track.getByTestId('reminder-message')).toHaveText(['LAST MART 提醒您： 別把物資券全拿去進貨，殭屍可不收賒帳。','LAST MART 關心您： 貨賣不完還有明天，防禦沒買夠，明天就要去投胎。','LAST MART 溫馨提示：商品滯銷頂多虧本，防禦不足，明天就會變成店裡的「無腦」常客。']);
 const m=(await money.boundingBox())!,c=(await cap.boundingBox())!,s=(await strip.boundingBox())!;expect(m.x+m.width).toBeLessThanOrEqual(s.x+1);expect(s.x+s.width).toBeLessThanOrEqual(c.x+1);
 const positions=await track.evaluate(el=>{const a=el.getAnimations()[0]!;a.pause();a.currentTime=0;const first=el.getBoundingClientRect().x;a.currentTime=24000;const mid=el.getBoundingClientRect().x;a.currentTime=48000;return {first,mid,repeat:el.getBoundingClientRect().x,iterations:getComputedStyle(el).animationIterationCount};});
 expect(positions.mid).toBeLessThan(positions.first);expect(Math.abs(positions.repeat-positions.first)).toBeLessThan(2);expect(positions.iterations).toBe('infinite');
 expect(await money.boundingBox()).toEqual(m);expect(await cap.boundingBox()).toEqual(c);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(track).toHaveCSS('animation-name','none');expect(await strip.evaluate(e=>e.scrollWidth>e.clientWidth)).toBe(true);
});
test('physical shelf slots show owned products and capacity blanks, categories pad three columns',async({page})=>{
 const g=newGame(undefined,42);const game={...g,run:{...g.run,inventory:{level:1,shelfSlots:15,items:products.map(p=>({productId:p.id,quantity:1,totalCost:p.baseCost}))}}};
 await page.goto('/');await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify(game)),{key,game});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();await page.getByRole('button',{name:'開始營業'}).click();
 const wall=page.getByTestId('shelf-wall');await expect(wall.locator(':scope > button')).toHaveCount(12);await expect(wall.getByTestId('vacant-shelf')).toHaveCount(3);await expect(wall.locator(':scope > *')).toHaveCount(15);
 expect(await wall.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBe(3);await wall.getByTestId('vacant-shelf').last().scrollIntoViewIfNeeded();expect(await wall.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
 await page.getByTestId('category-tabs').getByRole('button',{name:'罐頭'}).click();await expect(wall.locator(':scope > button')).toHaveCount(2);await expect(wall.getByTestId('vacant-shelf')).toHaveCount(1);expect(await wall.evaluate(e=>e.scrollTop)).toBe(0);
 await page.getByTestId('category-tabs').getByRole('button',{name:'飲品'}).click();await expect(wall.locator(':scope > button')).toHaveCount(3);await expect(wall.getByTestId('vacant-shelf')).toHaveCount(0);await expect(page.getByTestId('warehouse-capacity')).toHaveText('12 / 15 種');
});
