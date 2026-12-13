import type {DefenseSpec,DefenseStats} from '../domain/defense';
// Adjustable prototype cap, not a final game design limit.
export const prototypeMaxLevel=20;
const extend=(initial:number[],factor:number)=>{const values=[...initial];while(values.length<prototypeMaxLevel)values.push(Math.round(values[values.length-1]!*factor));return values;};
const turret=(damage:number):DefenseStats=>({damage,range:2,intervalMs:1000,resistancePercent:0,slowPercent:0});
const guard:DefenseStats={damage:0,range:1,intervalMs:1000,resistancePercent:10,slowPercent:0};
export const defenseCatalog=[
 {type:'prototype-turret',name:'原型砲塔',price:35,maxHp:extend([100,160,240],1.5),stats:extend([10,19,36],1.9).map(turret),enhancements:[
  {id:'firepower',name:'火力強化',description:'原型傷害 +5',bonus:{damage:5}},
  {id:'range',name:'射程強化',description:'原型射程 +1 格',bonus:{range:1}},
 ]},
 {type:'prototype-guard',name:'原型防護裝置',price:20,maxHp:extend([80,120,180],1.5),stats:Array.from({length:prototypeMaxLevel},()=>({...guard})),enhancements:[
  {id:'resistance',name:'抗性強化',description:'原型減傷 +15 個百分點',bonus:{resistancePercent:15}},
  {id:'control',name:'控制強化',description:'原型緩速 +20 個百分點',bonus:{slowPercent:20}},
 ]},
] as const satisfies readonly (DefenseSpec&{name:string})[];
export const defenseSpec=(type:string)=>defenseCatalog.find(s=>s.type===type);
