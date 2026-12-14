import {processingConfig as c} from './processing';
import type { Category } from './products';
export type Need = { kind: 'product'; value: string } | { kind: 'category'; value: Category } | { kind: 'purpose'; value: string };
export type OrderTemplate = { id: string; dialogue: string; needs: readonly Need[]; budget: number };
// Greybox customer templates; no named NPCs or final story.
export const legacyTemplates: readonly OrderTemplate[] = [
  { id: 'water', dialogue: '請給我一瓶瓶裝水。', needs: [{kind:'product',value:'water'}], budget: 25 },
  { id: 'drink', dialogue: '想買一件飲品。', needs: [{kind:'category',value:'飲品'}], budget: 25 },
  { id: 'meal', dialogue: '我需要兩件能充飢的食物。', needs: [{kind:'purpose',value:'充飢'},{kind:'purpose',value:'充飢'}], budget: 50 },
  { id: 'medical', dialogue: '請給我一件醫療用品。', needs: [{kind:'category',value:'醫療'}], budget: 35 },
  { id: 'travel', dialogue: '要一件飲品和一件乾糧，總共不能超過 40。', needs: [{kind:'category',value:'飲品'},{kind:'category',value:'乾糧'}], budget: 40 },
  { id: 'clean', dialogue: '我想買肥皂。', needs: [{kind:'product',value:'soap'}], budget: 22 },
  { id: 'canned', dialogue: '請給我一件罐頭。', needs: [{kind:'category',value:'罐頭'}], budget: 32 },
  { id: 'supplies', dialogue: '需要生活用品和飲品各一件。', needs: [{kind:'category',value:'生活用品'},{kind:'category',value:'飲品'}], budget: 45 },
];
// Additional greybox orders; legacy IDs and budgets must stay unchanged.
export const templates:readonly OrderTemplate[]=[...legacyTemplates,
 {id:'tea-specific',dialogue:'請給我一罐罐裝茶。',needs:[{kind:'product',value:'tea'}],budget:24},
 {id:'juice-specific',dialogue:'我想買一盒果汁。',needs:[{kind:'product',value:'juice'}],budget:29},
 {id:'water-pair',dialogue:'我要兩瓶瓶裝水。',needs:[{kind:'product',value:'water'},{kind:'product',value:'water'}],budget:39},
 {id:'drink-roomy',dialogue:'給我一件飲品，種類不限。',needs:[{kind:'category',value:'飲品'}],budget:31},
 {id:'drink-pair',dialogue:'我需要兩件飲品。',needs:[{kind:'category',value:'飲品'},{kind:'category',value:'飲品'}],budget:57},
 {id:'beans-specific',dialogue:'請給我一罐豆類罐頭。',needs:[{kind:'product',value:'beans'}],budget:27},
 {id:'fish-specific',dialogue:'我想買魚肉罐頭。',needs:[{kind:'product',value:'fish'}],budget:36},
 {id:'canned-roomy',dialogue:'有什麼罐頭都可以，給我一罐。',needs:[{kind:'category',value:'罐頭'}],budget:41},
 {id:'canned-pair',dialogue:'請給我兩罐罐頭。',needs:[{kind:'category',value:'罐頭'},{kind:'category',value:'罐頭'}],budget:65},
 {id:'crackers-specific',dialogue:'我要一包餅乾。',needs:[{kind:'product',value:'crackers'}],budget:20},
 {id:'noodles-specific',dialogue:'請給我一包泡麵。',needs:[{kind:'product',value:'noodles'}],budget:26},
 {id:'ration-specific',dialogue:'我要一根能量棒。',needs:[{kind:'product',value:'ration'}],budget:30},
 {id:'dry-category',dialogue:'我需要一件乾糧。',needs:[{kind:'category',value:'乾糧'}],budget:33},
 {id:'bandage-specific',dialogue:'請給我一卷繃帶。',needs:[{kind:'product',value:'bandage'}],budget:34},
 {id:'antiseptic-specific',dialogue:'我要一瓶消毒液。',needs:[{kind:'product',value:'antiseptic'}],budget:45},
 {id:'medical-roomy',dialogue:'我想買一件醫療用品，種類不限。',needs:[{kind:'category',value:'醫療'}],budget:42},
 {id:'medical-flex',dialogue:'請給我一件醫療用品，有需要就用得到。',needs:[{kind:'category',value:'醫療'}],budget:48},
 {id:'bandage-pair',dialogue:'請給我兩卷繃帶。',needs:[{kind:'product',value:'bandage'},{kind:'product',value:'bandage'}],budget:70},
 {id:'antiseptic-pair',dialogue:'我需要兩瓶消毒液。',needs:[{kind:'product',value:'antiseptic'},{kind:'product',value:'antiseptic'}],budget:85},
 {id:'medical-kit',dialogue:'我要一卷繃帶和一瓶消毒液。',needs:[{kind:'product',value:'bandage'},{kind:'product',value:'antiseptic'}],budget:76},
 {id:'medical-pair',dialogue:'請給我兩件醫療用品。',needs:[{kind:'category',value:'醫療'},{kind:'category',value:'醫療'}],budget:82},
 {id:'tissue-specific',dialogue:'我想買一包衛生紙。',needs:[{kind:'product',value:'tissue'}],budget:23},
 {id:'daily-category',dialogue:'請給我一件生活用品。',needs:[{kind:'category',value:'生活用品'}],budget:28},
 {id:'daily-pair',dialogue:'我需要兩件生活用品。',needs:[{kind:'category',value:'生活用品'},{kind:'category',value:'生活用品'}],budget:46},
];
export const processingOrder:OrderTemplate={id:c.orderId,dialogue:'請幫我沖泡一份熱泡麵。',needs:[{kind:'product',value:c.outputId}],budget:c.budget};
export const processingPairOrder:OrderTemplate={id:c.orderId+'-pair',dialogue:'請幫我沖泡兩份熱泡麵。',needs:[{kind:'product',value:c.outputId},{kind:'product',value:c.outputId}],budget:c.budget*2};
export const templateById = (id: string) => id===processingOrder.id?processingOrder:id===processingPairOrder.id?processingPairOrder:templates.find(t=>t.id===id);
