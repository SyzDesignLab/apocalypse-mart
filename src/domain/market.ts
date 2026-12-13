import {processingConfig as c} from '../data/processing';
import {gameConfig} from '../config/game';
import {marketEvents,eventById,type MarketEvent} from '../data/marketEvents';
import {categories,products,type Category} from '../data/products';
import {templateById,type Need} from '../data/orders';
export type MarketNotice={eventId:string;announcedDay:number;effectiveDay:number};
export type MarketBaseline={productId:string;price:number;remaining:number};
export type MarketState={firstDay:number;notices:MarketNotice[];initialOffers:MarketBaseline[];skipDaySeven?:true};
export function noticesFor(seed:number,firstDay:number,day:number,legacy=false,skipDaySeven=false):MarketNotice[]{
 const notices:MarketNotice[]=[];
 for(let d=firstDay;d<=day&&(!legacy||d<gameConfig.legacyChapterDays);d+=2){
  if(skipDaySeven&&d===gameConfig.legacyChapterDays)continue;
  const random=(Math.imul(seed^Math.imul(d,0x9e3779b1),1664525)+1013904223)>>>0;
  notices.push({eventId:marketEvents[random%marketEvents.length]!.id,announcedDay:d,effectiveDay:d+1});
 }
 return notices;
}
export function activeEvent(notices:readonly MarketNotice[],day:number):MarketEvent|undefined{
 const n=notices.find(n=>n.effectiveDay===day);return n?eventById(n.eventId):undefined;
}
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
