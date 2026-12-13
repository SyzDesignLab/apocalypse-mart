import type {DefenseSpec} from '../domain/defense';
// Greybox candidates only. No real combat or final balance yet.
export const defenseCatalog=[
 {type:'prototype-turret',name:'原型砲塔',price:35,maxHp:[100,160,240]},
 {type:'prototype-guard',name:'原型防護裝置',price:20,maxHp:[80,120,180]},
] as const satisfies readonly (DefenseSpec&{name:string})[];
export const defenseSpec=(type:string)=>defenseCatalog.find(s=>s.type===type);
