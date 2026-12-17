import type {DefenseSpec,DefenseStats} from '../domain/defense';
import {nightBalance} from '../config/nightBalance';
// Adjustable prototype cap, not a final game design limit.
export const prototypeMaxLevel=20;
const extend=(initial:number[],factor:number)=>{const values=[...initial];while(values.length<prototypeMaxLevel)values.push(Math.round(values[values.length-1]!*factor));return values;};
const damageLevels=(base:number)=>Array.from({length:prototypeMaxLevel},(_,i)=>Math.round(base*Math.pow(nightBalance.towerGrowth,i)));
const turret=(damage:number):DefenseStats=>({damage,range:2,globalRange:true,targetMode:'single',intervalMs:200,resistancePercent:0,slowPercent:0});
const guard:DefenseStats={damage:0,range:1,intervalMs:1000,resistancePercent:10,slowPercent:0};
export const defenseCatalog=[
 {type:'prototype-turret',name:'機槍塔',price:35,maxHp:extend([100,160,240],1.5),stats:damageLevels(2).map(turret),enhancements:[
  {id:'firepower',name:'火力強化',description:'原型傷害 +5',bonus:{damage:5}},
  {id:'range',name:'射程強化',description:'全地圖射程已涵蓋；替代效果待定',bonus:{}},
 ]},
 {type:'prototype-guard',name:'舊式防護裝置',retired:true,price:20,maxHp:extend([80,120,180],1.5),stats:Array.from({length:prototypeMaxLevel},()=>({...guard})),enhancements:[
  {id:'resistance',name:'抗性強化',description:'原型減傷 +15 個百分點',bonus:{resistancePercent:15}},
  {id:'control',name:'控制強化',description:'原型緩速 +20 個百分點',bonus:{slowPercent:20}},
 ]},
 {type:'mortar-tower',name:'迫擊砲塔',price:60,maxHp:extend([100,160,240],1.5),stats:damageLevels(25).map(damage=>({damage,range:3,targetMode:'area' as const,blastRadius:1.2,intervalMs:2200,resistancePercent:0,slowPercent:0})),enhancements:[
  {id:'firepower',name:'火力強化',description:'原型傷害 +5',bonus:{damage:5}},
  {id:'range',name:'射程強化',description:'原型射程 +1 格',bonus:{range:1}},
 ]},
 {type:'shock-tower',name:'電擊塔',price:20,maxHp:extend([80,120,180],1.5),stats:damageLevels(3).map(damage=>({damage,range:2,targetMode:'small-area' as const,intervalMs:1200,resistancePercent:0,slowPercent:25,attackSlowPercent:20,controlDurationMs:2000})),enhancements:[
  {id:'control',name:'控制強化',description:'原型緩速 +20 個百分點',bonus:{slowPercent:20}},
  {id:'range',name:'射程強化',description:'原型射程 +1 格',bonus:{range:1}},
 ]},
] as const satisfies readonly (DefenseSpec&{name:string})[];
// Keep retired IDs readable and sellable; never create new copies.
export const deploymentCatalog=[defenseCatalog[0],defenseCatalog[2],defenseCatalog[3]] as const;
export const defenseSpec=(type:string)=>defenseCatalog.find(s=>s.type===type);

// Existing in-progress DEV-10 battles retain their original damage curve.
export const legacyDefenseCatalog:readonly DefenseSpec[]=defenseCatalog.map(s=>({...s,stats:s.type==='prototype-turret'?extend([10,19,36],1.9).map(d=>turret(Math.round(d/5))):s.type==='mortar-tower'?extend([25,48,91],1.9).map((damage,i)=>({...s.stats[i]!,damage})):s.type==='shock-tower'?extend([3,6,11],1.9).map((damage,i)=>({...s.stats[i]!,damage})):s.stats}));
