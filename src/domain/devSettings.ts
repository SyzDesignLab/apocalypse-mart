import type {Run} from './session';
export type TestSpeed=1|2|5|10;
export type DevSettings={speed?:TestSpeed;freePurchase?:true;skipAnimation?:true;gateImmune?:true;freezeSpawn?:true;freezeMovement?:true;showCollision?:true;showDamage?:true;hideHealth?:true;showRange?:true};
export const devSwitches=['freePurchase','skipAnimation','gateImmune','freezeSpawn','freezeMovement','showCollision','showDamage','hideHealth','showRange'] as const;
export type DevSwitch=typeof devSwitches[number];
export function validDevSettings(v:unknown):v is DevSettings{
 return typeof v==='object'&&v!==null&&!Array.isArray(v)&&Object.entries(v).every(([key,value])=>key==='speed'?[1,2,5,10].includes(Number(value))&&typeof value==='number':devSwitches.includes(key as DevSwitch)&&value===true);
}
export const freePurchase=(run:Run)=>run.devTest===true&&run.devSettings?.freePurchase===true;
export function fundedRun(run:Run):Run{return freePurchase(run)?{...run,money:Math.max(run.money,1000000000)}:run;}
// Execute normal prices, availability and accounting. Only the cash reimbursement is
// an explicitly identified test adjustment, never a sale or other operating income.
export function reimburseTestPurchase(before:Run,funded:Run,after:Run):Run{
 if(funded===before||after===funded)return after===funded?before:after;
 const cost=funded.money-after.money;
 // Reimbursed equipment is free: retain gross test accounting, not a sellable fictional investment.
 const defense=after.defense&&after.defense!==funded.defense?{...after.defense,units:after.defense.units.map(unit=>funded.defense?.units.some(old=>old.slot===unit.slot)?unit:{...unit,paidCost:0})}:after.defense;
 return {...after,...(defense?{defense}:{}),money:before.money,devCashDelta:(before.devCashDelta??0)+cost};
}
