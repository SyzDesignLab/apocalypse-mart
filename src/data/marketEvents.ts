import type {Category} from './products';
export type MarketEvent={id:string;title:string;message:string;category:Category;costPercent:number;salePercent:number;stockPercent:number;demandPercent:number};
// Provisional greybox values; all modifiers apply only on the announced effective day.
export const marketEvents:readonly MarketEvent[]=[
 {id:'water-shortage',title:'飲品供應短缺',message:'有倖存者回報運水車隊延誤，明日飲品進貨較貴、供應減少，需求增加。',category:'飲品',costPercent:120,salePercent:110,stockPercent:75,demandPercent:40},
 {id:'medical-demand',title:'醫療物資需求增加',message:'附近避難所缺少醫療物資，明日醫療用品進貨及售價上升，需求增加。',category:'醫療',costPercent:110,salePercent:110,stockPercent:100,demandPercent:40},
 {id:'canned-delivery',title:'罐頭補給抵達',message:'商隊預計明日抵達，罐頭供應增加、進價及售價下降。',category:'罐頭',costPercent:85,salePercent:90,stockPercent:150,demandPercent:0},
];
export const eventById=(id:string)=>marketEvents.find(e=>e.id===id);

// Scripted events may be scheduled by a future story chapter. No invented story dates.
export type StoryMarketDay={day:number;eventId:string};
export const storyMarketSchedule:readonly StoryMarketDay[]=[];
export const randomMarketChance=35; // provisional percentage, adjustable
