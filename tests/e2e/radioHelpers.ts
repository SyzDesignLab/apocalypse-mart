import {errors,type Page} from '@playwright/test';
import type {Run} from '../../src/domain/session';
import {noticesFor,activeEvent} from '../../src/domain/market';
import {generateSupplier} from '../../src/domain/procurement';
import {generateTradingDay} from '../../src/domain/checkout';
export async function finishRadio(page:Page){
 const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem('apocalypse-mart:save')??'null')?.run?.radioPending===true);
 if(!pending)return;
 const next=page.getByTestId('market-radio').getByRole('button',{name:'開始新的一天',exact:true});
 const reduced=await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 // Reduced motion completes its zero-duration stages automatically; the temporary
 // skip button may disappear between the actionability check and the click.
 if(!reduced){
  const skip=page.getByRole('button',{name:'略過轉場',exact:true});
  if(await skip.isVisible()){
   try{await skip.click({timeout:1500});}
   catch(error){if(!(error instanceof errors.TimeoutError))throw error;}
  }
 }
 // If a normal-motion transition ended while clicking skip, wait for the real radio
 // instead. Always acknowledge through the actual UI, exactly once.
 await next.click();
}
export async function phaseName(page:Page){
 return page.evaluate(()=>{const run=JSON.parse(localStorage.getItem('apocalypse-mart:save')!).run;return run.feedbackPending?'白天':({morning:'清晨',day:'白天',dusk:'黃昏',night:'夜晚',midnight:'深夜'} as Record<string,string>)[run.phase];});
}
// Build historical fixtures using the real historical schedule, not the new format.
export function legacyMarketRun(run:Run,legacy=true):Run{
 const firstDay=run.market?.firstDay??run.day;
 const notices=noticesFor(run.seed,firstDay,run.day,legacy);
 const event=activeEvent(notices,run.day);
 const supplier=generateSupplier(run.seed,run.day,event);
 const trading=generateTradingDay(run.seed,run.day,event,run.trading.orderModel??1);
 trading.closed=run.phase!=='morning'&&run.phase!=='day';
 return {...run,supplier,trading,market:{firstDay,notices,initialOffers:supplier.offers.map(o=>({...o}))}};
}
