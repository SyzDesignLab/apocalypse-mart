import type { Category } from './products';
export type Need = { kind: 'product'; value: string } | { kind: 'category'; value: Category } | { kind: 'purpose'; value: string };
export type OrderTemplate = { id: string; dialogue: string; needs: readonly Need[]; budget: number };
// Greybox customer templates; no named NPCs or final story.
export const templates: readonly OrderTemplate[] = [
  { id: 'water', dialogue: '請給我一瓶瓶裝水。', needs: [{kind:'product',value:'water'}], budget: 25 },
  { id: 'drink', dialogue: '想買一件飲品。', needs: [{kind:'category',value:'飲品'}], budget: 25 },
  { id: 'meal', dialogue: '我需要兩件能充飢的食物。', needs: [{kind:'purpose',value:'充飢'},{kind:'purpose',value:'充飢'}], budget: 50 },
  { id: 'medical', dialogue: '請給我一件醫療用品。', needs: [{kind:'category',value:'醫療'}], budget: 35 },
  { id: 'travel', dialogue: '要一件飲品和一件乾糧，總共不能超過 40。', needs: [{kind:'category',value:'飲品'},{kind:'category',value:'乾糧'}], budget: 40 },
  { id: 'clean', dialogue: '我想買肥皂。', needs: [{kind:'product',value:'soap'}], budget: 22 },
  { id: 'canned', dialogue: '請給我一件罐頭。', needs: [{kind:'category',value:'罐頭'}], budget: 32 },
  { id: 'supplies', dialogue: '需要生活用品和飲品各一件。', needs: [{kind:'category',value:'生活用品'},{kind:'category',value:'飲品'}], budget: 45 },
];
export const templateById = (id: string) => templates.find(t=>t.id===id);
