// DEV-11 initial tuning. All formulas use day only, never the player's assets.
export const nightBalance={
 baseHp:12,baseSpeed:.62,baseGateDamage:3,hpGrowth:.09,gateGrowth:.03,
 exponentialUntil:30,lateEnemyStep:10,lateStepDays:5,firstCount:15,dailyCount:5,
 towerGrowth:1.8,maxSlow:70,armorMachineResistance:.3,
 spawnStartMs:1500,spawnSpanMs:36000,waveGapMs:2500,corpseMs:800,
} as const;
export const dailyMultiplier=(day:number,growth:number)=>Math.pow(1+growth,Math.min(day,nightBalance.exponentialUntil)-1)*(1+Math.max(0,day-nightBalance.exponentialUntil)*growth);
export const dailyEnemyCount=(day:number)=>nightBalance.firstCount+nightBalance.dailyCount*(Math.min(day,30)-1)+nightBalance.lateEnemyStep*Math.floor(Math.max(0,day-30)/nightBalance.lateStepDays);
export const dailyWaveCount=(day:number)=>day===1?1:day<=4?2:day<=10?3:day<=20?4:5;
