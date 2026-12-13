import {processingConfig as c} from '../data/processing';
import {gameConfig} from '../config/game';
import {marketEvents,eventById,storyMarketSchedule,randomMarketChance,type StoryMarketDay,type MarketEvent} from '../data/marketEvents';
import {categories,products,type Category} from '../data/products';
import {templateById,type Need} from '../data/orders';
export type MarketNotice={eventId:string;announcedDay:number;effectiveDay:number;source?:'random'|'story'};
export type MarketBaseline={productId:string;price:number;remaining:number};
export type MarketState={firstDay:number;notices:MarketNotice[];initialOffers:MarketBaseline[];skipDaySeven?:true;randomFrom?:number;previewFrom?:number};
export function noticesFor(seed:number,firstDay:number,day:number,legacy=false,skipDaySeven=false):MarketNotice[]{
 const notices:MarketNotice[]=[];
 for(let d=firstDay;d<=day&&(!legacy||d<gameConfig.legacyChapterDays);d+=2){
  if(skipDaySeven&&d===gameConfig.legacyChapterDays)continue;
  const random=(Math.imul(seed^Math.imul(d,0x9e3779b1),1664525)+1013904223)>>>0;
  notices.push({eventId:marketEvents[random%marketEvents.length]!.id,announcedDay:d,effectiveDay:d+1});
 }
 return notices;
}
// Legacy notices already announced remain valid; only newly generated days switch schedules.
export function scheduledNoticesFor(seed:number,firstDay:number,day:number,randomFrom:number,skipDaySeven=false,story:readonly StoryMarketDay[]=storyMarketSchedule,previewFrom?:number):MarketNotice[]{
 const notices=noticesFor(seed,firstDay,randomFrom-1,false,skipDaySeven);
 const occupied=new Set(notices.map(n=>n.effectiveDay));
 for(let d=randomFrom;d<=day+(previewFrom!==undefined?1:0);d++){
  const advance=previewFrom!==undefined&&d>previewFrom;
  if(previewFrom!==undefined&&d===previewFrom)continue; // transition day was not pre-announced
  if(d>day&&!advance)continue;
  const announcedDay=advance?d-1:d;
  if(occupied.has(d))continue; // keep an already promised legacy event
  const scripted=story.find(n=>n.day===d&&eventById(n.eventId));
  if(scripted){notices.push({eventId:scripted.eventId,announcedDay,effectiveDay:d,source:'story'});continue;}
  if(d===1)continue; // first morning has no random event
  // Mix seed and date independently for reproducible chance and type.
  let n=(seed^Math.imul(d,0x9e3779b1))>>>0;
  n=Math.imul(n^(n>>>16),0x85ebca6b)>>>0;n=Math.imul(n^(n>>>13),0xc2b2ae35)>>>0;n=(n^(n>>>16))>>>0;
  if(n%100>=randomMarketChance)continue;
  notices.push({eventId:marketEvents[(n>>>8)%marketEvents.length]!.id,announcedDay,effectiveDay:d,source:'random'});
 }
 return notices;
}
export function activeEvent(notices:readonly MarketNotice[],day:number):MarketEvent|undefined{
 const n=notices.find(n=>n.effectiveDay===day);return n?eventById(n.eventId):undefined;
}
export const tomorrowNotice=(notices:readonly MarketNotice[],day:number)=>notices.find(n=>n.announcedDay<=day&&n.effectiveDay===day+1);
export function currentMarketNotice(notices:readonly MarketNotice[],day:number){return notices.find(n=>n.effectiveDay===day)??notices.find(n=>n.announcedDay===day);}
export const adjusted=(base:number,percent:number)=>Math.max(1,Math.round(base*percent/100));
export function needCategories(need:Need):Category[]{
 if(need.kind==='product'&&need.value===c.outputId)return ['乾糧'];
 return categories.filter(c=>products.some(p=>p.category===c&&(need.kind==='category'?p.category===need.value:need.kind==='product'?p.id===need.value:p.purpose===need.value)));
}
export function demandForecast(orderIds:readonly string[]){
 const counts=categories.map(category=>({category,count:orderIds.reduce((sum,id)=>sum+(templateById(id)?.needs.filter(n=>needCategories(n).includes(category)).length??0),0)}));
 const max=Math.max(0,...counts.map(c=>c.count));
 return {customers:orderIds.length,popular:counts.filter(c=>c.count===max&&max>0).map(c=>c.category)};
}
