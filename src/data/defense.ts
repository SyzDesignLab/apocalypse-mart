import type {DefenseSpec,DefenseStats} from '../domain/defense';
import {nightBalance,combat16} from '../config/nightBalance';
import {extendEnhancements,machineSpecials,mortarSpecials,shockSpecials} from './defenseEnhancements';
// Adjustable prototype cap, not a final game design limit.
export const prototypeMaxLevel=20;
const extend=(initial:number[],factor:number)=>{const values=[...initial];while(values.length<prototypeMaxLevel)values.push(Math.round(values[values.length-1]!*factor));return values;};
const damageLevels=(base:number)=>Array.from({length:prototypeMaxLevel},(_,i)=>Math.round(base*Math.pow(nightBalance.towerGrowth,i)));
const turret=(damage:number):DefenseStats=>({damage,range:2,globalRange:true,targetMode:'single',intervalMs:200,resistancePercent:0,slowPercent:0});
const guard:DefenseStats={damage:0,range:1,intervalMs:1000,resistancePercent:10,slowPercent:0};
export const model2DefenseCatalog=[
 {type:'prototype-turret',name:'機槍塔',price:35,maxHp:extend([100,160,240],1.5),stats:damageLevels(2).map(turret),enhancements:[
  {id:'firepower',category:'performance',name:'火力強化',description:'原型傷害 +5',bonus:{damage:5}},
  {id:'range',category:'performance',name:'射程強化',description:'全地圖射程已涵蓋；替代效果待定',bonus:{}},
 ]},
 {type:'prototype-guard',name:'舊式防護裝置',retired:true,price:20,maxHp:extend([80,120,180],1.5),stats:Array.from({length:prototypeMaxLevel},()=>({...guard})),enhancements:[
  {id:'resistance',category:'mechanism',name:'抗性強化',description:'原型減傷 +15 個百分點',bonus:{resistancePercent:15}},
  {id:'control',category:'mechanism',name:'控制強化',description:'原型緩速 +20 個百分點',bonus:{slowPercent:20}},
 ]},
 {type:'mortar-tower',name:'迫擊砲塔',price:60,maxHp:extend([100,160,240],1.5),stats:damageLevels(25).map(damage=>({damage,range:3,targetMode:'area' as const,blastRadius:1.2,intervalMs:2200,resistancePercent:0,slowPercent:0})),enhancements:[
  {id:'firepower',category:'performance',name:'火力強化',description:'原型傷害 +5',bonus:{damage:5}},
  {id:'range',category:'performance',name:'射程強化',description:'原型射程 +1 格',bonus:{range:1}},
 ]},
 {type:'shock-tower',name:'電擊塔',price:20,maxHp:extend([80,120,180],1.5),stats:damageLevels(3).map(damage=>({damage,range:2,targetMode:'small-area' as const,intervalMs:1200,resistancePercent:0,slowPercent:25,attackSlowPercent:20,controlDurationMs:2000})),enhancements:[
  {id:'control',category:'mechanism',name:'控制強化',description:'原型緩速 +20 個百分點',bonus:{slowPercent:20}},
  {id:'range',category:'performance',name:'射程強化',description:'原型射程 +1 格',bonus:{range:1}},
 ]},
] as const satisfies readonly (DefenseSpec&{name:string})[];
const levels=(fn:(offset:number)=>DefenseStats)=>Array.from({length:prototypeMaxLevel},(_,i)=>fn(i));
const {machine,mortar,shock}=combat16.weapon;
const scale=(weapon:typeof machine|typeof mortar|typeof shock,i:number)=>({
 damage:weapon.damage*(1+weapon.damageGrowth)**i,intervalMs:weapon.intervalMs/(1+weapon.frequencyGrowth)**i,minIntervalMs:weapon.minIntervalMs,
});
export const combat16DefenseCatalog=[
 {...model2DefenseCatalog[0],stats:levels(i=>({...turret(0),...scale(machine,i),armorPierce:Math.min(machine.pierceMax,i*machine.pierceStep)}))},
 model2DefenseCatalog[1],
 {...model2DefenseCatalog[2],stats:levels(i=>({...model2DefenseCatalog[2].stats[0]!,...scale(mortar,i),blastRadius:Math.min(mortar.radiusMax,mortar.radius*(1+mortar.radiusGrowth)**i)}))},
 {...model2DefenseCatalog[3],stats:levels(i=>({...model2DefenseCatalog[3].stats[0]!,...scale(shock,i),slowPercent:Math.min(shock.slowMax,shock.slow+i*shock.slowStep),controlDurationMs:shock.controlMs+i*shock.controlStepMs}))},
] as const satisfies readonly (DefenseSpec&{name:string})[];
export const defenseCatalog=[
 {...combat16DefenseCatalog[0],effects19:true,enhancements:extendEnhancements(combat16DefenseCatalog[0].enhancements,machineSpecials)},
 combat16DefenseCatalog[1],
 {...combat16DefenseCatalog[2],effects19:true,enhancements:extendEnhancements(combat16DefenseCatalog[2].enhancements,mortarSpecials,true)},
 {...combat16DefenseCatalog[3],effects19:true,enhancements:extendEnhancements(combat16DefenseCatalog[3].enhancements,shockSpecials)},
] as const satisfies readonly (DefenseSpec&{name:string})[];
// Keep retired IDs readable and sellable; never create new copies.
export const deploymentCatalog=[defenseCatalog[0],defenseCatalog[2],defenseCatalog[3]] as const;
export const defenseSpec=(type:string)=>defenseCatalog.find(s=>s.type===type);

// Existing in-progress DEV-10 battles retain their original damage curve.
export const legacyDefenseCatalog:readonly DefenseSpec[]=model2DefenseCatalog.map(s=>({...s,stats:s.type==='prototype-turret'?extend([10,19,36],1.9).map(d=>turret(Math.round(d/5))):s.type==='mortar-tower'?extend([25,48,91],1.9).map((damage,i)=>({...s.stats[i]!,damage})):s.type==='shock-tower'?extend([3,6,11],1.9).map((damage,i)=>({...s.stats[i]!,damage})):s.stats}));
